// The two tools the assistant uses on the knowledge base (`ai_knowledge`):
// `search_knowledge` and `report_gap`. Shared by `chat-ai-reply` (real
// customer chats) and `ai-knowledge-test` (the console's "Hỏi thử" box).
//
// Both run with the service role: customers never query the knowledge base
// themselves, `search_ai_knowledge()` is granted to the service role only.
import type { ClaudeTool } from "./claude.ts";

export interface SearchLog {
  query: string;
  ids: string[];
  titles: string[];
}

interface Options {
  /** The chat the question came from; null in the console test. */
  threadId: string | null;
  /** Write each search to `ai_reply_sources` and each gap to
   * `ai_knowledge_gaps`. Off for the console test, which must not pollute
   * the gap list staff work from. */
  record: boolean;
  /** Collects what was searched, for the caller to show or log. */
  searches?: SearchLog[];
  gaps?: string[];
}

// deno-lint-ignore no-explicit-any
export function knowledgeTools(admin: any, options: Options): ClaudeTool[] {
  return [
    {
      definition: {
        name: "search_knowledge",
        description:
          "Tìm trong kho kiến thức của TheraHOME (cách dùng máy TheraNECK+, kích hoạt, dùng thử, lộ trình, tập cùng chuyên viên, nhắc nhở, hồ sơ, đăng nhập, lịch hẹn, mua hàng, sản phẩm và giá, cộng đồng, câu hỏi thường gặp). Trả về tối đa 5 mục liên quan nhất. Gọi trước khi trả lời mọi câu hỏi về cách làm, tính năng, sản phẩm, giá hay chính sách.",
        input_schema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Vài từ khoá ngắn bằng tiếng Việt (có hoặc không dấu), ví dụ: \"máy không bật\", \"kich hoat lo trinh\", \"mức xung điện\".",
            },
          },
          required: ["query"],
          additionalProperties: false,
        },
        strict: true,
      },
      run: async (input: { query?: string }) => {
        const query = String(input?.query ?? "").trim().slice(0, 200);
        if (!query) return "Từ khoá trống.";
        const { data, error } = await admin.rpc("search_ai_knowledge", { p_query: query, p_limit: 5 });
        if (error) {
          console.error("search_ai_knowledge failed:", error);
          return "Tra cứu đang lỗi; trả lời bằng thông tin trong hướng dẫn, hoặc mời khách nhắn đội ngũ hỗ trợ.";
        }
        const rows = (data ?? []) as Array<{ id: string; title: string; body: string }>;
        options.searches?.push({ query, ids: rows.map((row) => row.id), titles: rows.map((row) => row.title) });
        if (options.record) {
          const { error: logError } = await admin
            .from("ai_reply_sources")
            .insert({ thread_id: options.threadId, query, knowledge_ids: rows.map((row) => row.id) });
          if (logError) console.error("could not log the search:", logError);
        }
        if (rows.length === 0) return "Không tìm thấy mục nào khớp. Thử từ khoá khác, hoặc báo lỗ hổng bằng report_gap.";
        return rows.map((row, index) => `[${index + 1}] ${row.title}\n${row.body}`).join("\n\n---\n\n");
      },
    },
    {
      definition: {
        name: "report_gap",
        description:
          "Ghi lại một câu hỏi mà kho kiến thức không có câu trả lời, để đội ngũ TheraHOME bổ sung. Gọi khi đã tra cứu mà vẫn không đủ thông tin để trả lời. Không đưa thông tin cá nhân của khách vào.",
        input_schema: {
          type: "object",
          properties: {
            question: { type: "string", description: "Câu hỏi của khách, viết lại ngắn gọn, không có tên, số điện thoại, email hay địa chỉ." },
          },
          required: ["question"],
          additionalProperties: false,
        },
        strict: true,
      },
      run: async (input: { question?: string }) => {
        const question = String(input?.question ?? "").trim().slice(0, 500);
        if (!question) return "Câu hỏi trống.";
        options.gaps?.push(question);
        if (options.record) {
          const { error } = await admin.from("ai_knowledge_gaps").insert({ question, thread_id: options.threadId });
          if (error) console.error("could not record the gap:", error);
        }
        return "Đã ghi nhận. Giờ hãy nói thật với khách là bạn chưa có thông tin chính xác và mời khách nhắn Đội ngũ hỗ trợ TheraHOME.";
      },
    },
  ];
}
