// Things the assistant can DO in the customer's app, not just explain
// (2026-12-04): open a screen or a lesson, write down today's discomfort
// score, set a reminder, count water.
//
// Nothing here touches the database. A tool call only RECORDS what was asked;
// `chat-ai-reply` hands the list back in its response and the app carries it
// out under the customer's own login (`src/hooks/useAiActions.ts`), through
// the same code a tap would run. So an action can never do more than the
// customer could do by hand, and a build that does not know an action simply
// ignores it.
//
// Carried out at once, with no "are you sure?" step — owner decision
// 2026-12-04. That is why the list stops where it does: everything here is
// the customer's own data and can be undone by saying or tapping the
// opposite. Buying, posting to the community, messaging staff and deleting
// anything are NOT actions, and should not become ones without a
// confirmation step of their own.
//
// Only offered to an app that says it can run them (`client.actions` in the
// request body), so builds from before this file answer exactly as before.
import type { ClaudeTool } from "./claude.ts";

/** Bumped when an action's shape changes in a way an older app would get
 * wrong. The app sends the version it understands. */
export const APP_ACTIONS_VERSION = 1;

export const APP_SCREENS = [
  "home",
  "roadmap",
  "store",
  "community",
  "new_post",
  "profile",
  "edit_profile",
  "account",
  "reminder_settings",
  "notifications",
  "support_chat",
  "appointments",
  "book_appointment",
  "subscription",
  "referral",
  "help",
] as const;
export type AppScreen = (typeof APP_SCREENS)[number];

export type AppAction =
  | { type: "open_screen"; screen: AppScreen }
  | { type: "open_day"; day: number }
  | { type: "log_discomfort"; score: number }
  | { type: "set_reminder"; kind: "morning" | "evening"; enabled: boolean; time: string | null }
  | { type: "log_water"; cups: number; mode: "add" | "set" };

/** At most this many per reply: one request should not turn into a script. */
const MAX_ACTIONS = 3;

/** Appended to the system prompt when the app can run actions. Vietnamese
 * like the rest of the prompt; LANGUAGE_RULE still decides the reply
 * language. */
export const APP_ACTIONS_RULE =
  "THAO TÁC TRONG ỨNG DỤNG: bạn có các công cụ open_screen, open_day, log_discomfort, set_reminder và log_water để LÀM HỘ khách ngay trong ứng dụng. " +
  "Khi khách RA LỆNH hoặc NHỜ làm một việc mà công cụ làm được (\"mở lộ trình\", \"mở bài ngày 3\", \"ghi mức đau 4\", \"nhắc tôi tập lúc 8 giờ tối\", \"tắt nhắc buổi sáng\", \"tôi vừa uống 2 cốc nước\"), hãy gọi công cụ NGAY, không hỏi lại \"bạn có chắc không\", rồi trả lời MỘT câu ngắn nói bạn đã làm gì. " +
  "Khi khách chỉ HỎI cách làm (\"đặt nhắc nhở ở đâu?\", \"làm sao xem lộ trình?\") thì hướng dẫn như bình thường và có thể mở đúng màn hình đó cho khách. " +
  "Không tự bịa con số: thiếu mức khó chịu, giờ nhắc hay số cốc nước thì hỏi lại một câu thay vì đoán. " +
  "Không gọi log_discomfort hay open_day khi khách chưa kích hoạt lộ trình; hãy nói khách cần kích hoạt trước. " +
  "Nếu khách nhờ một việc không có công cụ (mua hàng, đăng bài, đổi mật khẩu, xoá tài khoản, gọi nhân viên), đừng nói là đã làm: hướng dẫn khách tự làm, hoặc mở màn hình gần nhất. " +
  "Mức khó chịu khách kể kèm dấu hiệu đáng lo (tê lan xuống tay, yếu cơ, đau dữ dội, chóng mặt) vẫn phải được khuyên đi khám như quy tắc an toàn ở trên, dù bạn có ghi điểm hộ hay không.";

/** Appended when the customer SPOKE. Answers are shown as text, not read
 * aloud (the reply voice was removed 2026-12-04). What matters here is the
 * split the app relies on: a pure command is answered by one short sentence
 * and is then not kept in the chat; anything longer is kept (see
 * `isConfirmationOnly`). */
export const VOICE_RULE =
  "GIỌNG NÓI: khách vừa nói bằng giọng nói. Nếu khách CHỈ ra lệnh (mở màn hình, ghi điểm, đặt nhắc, ghi nước), gọi công cụ rồi trả lời đúng MỘT câu xác nhận thật ngắn, dưới 15 chữ — lệnh này sẽ không hiện trong khung chat. Nếu khách HỎI, hoặc vừa ra lệnh vừa hỏi, hoặc bạn cần khuyên điều gì (kể cả khuyên đi khám), hãy trả lời đầy đủ như với câu gõ; câu trả lời đó sẽ hiện trong khung chat. " +
  "Lời khách được máy chuyển từ giọng nói nên có thể sai chính tả hoặc nhầm từ gần âm (ví dụ tên máy TheraNECK, TheraBACK): hãy đoán theo ngữ cảnh, và nếu không chắc thì hỏi lại ngắn gọn.";

/** Longest reply still treated as a bare "done" for a spoken command. A
 * longer one carries an explanation or advice and must stay readable in the
 * chat, even when the model also opened a screen or logged something. */
export const CONFIRMATION_MAX_CHARS = 120;

export function isConfirmationOnly(reply: string): boolean {
  return reply.trim().length <= CONFIRMATION_MAX_CHARS;
}

function asInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** "8:5", "08:05", "20h30", "20:30:00" → "08:05" / "20:30"; anything else null. */
export function normalizeTime(value: unknown): string | null {
  const match = String(value ?? "").trim().match(/^(\d{1,2})\s*[:hH.]\s*(\d{1,2})?/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * The tools, writing into `collected`. Each one answers the model with what
 * the app will do, so the reply can say so in the customer's language.
 */
export function appActionTools(collected: AppAction[]): ClaudeTool[] {
  function add(action: AppAction, done: string): string {
    if (collected.length >= MAX_ACTIONS) return "Đã đủ số thao tác cho một lần trả lời; không thực hiện thêm. Hãy nói khách nhắn lại nếu còn việc khác.";
    collected.push(action);
    return done;
  }

  return [
    {
      definition: {
        name: "open_screen",
        description:
          "Mở một màn hình trong ứng dụng cho khách. home: trang chủ; roadmap: lộ trình tập; store: cửa hàng; community: cộng đồng; new_post: viết bài cộng đồng; profile: hồ sơ; edit_profile: sửa hồ sơ; account: cài đặt tài khoản (ngôn ngữ, quốc gia); reminder_settings: cài đặt nhắc nhở và thông báo; notifications: hộp thông báo; support_chat: chat với đội ngũ TheraHOME; appointments: lịch hẹn với chuyên viên; book_appointment: đặt lịch hẹn mới; subscription: các gói đăng ký; referral: giới thiệu bạn bè; help: trợ giúp.",
        input_schema: {
          type: "object",
          properties: { screen: { type: "string", enum: [...APP_SCREENS] } },
          required: ["screen"],
          additionalProperties: false,
        },
      },
      run: (input: { screen?: string }) => {
        const screen = APP_SCREENS.find((name) => name === input?.screen);
        if (!screen) return Promise.resolve("Không có màn hình này. Hướng dẫn khách bằng lời.");
        return Promise.resolve(add({ type: "open_screen", screen }, "Ứng dụng sẽ mở màn hình này ngay sau câu trả lời của bạn."));
      },
    },
    {
      definition: {
        name: "open_day",
        description:
          "Mở bài tập của một ngày trong lộ trình khách đang theo. `day` là số ngày (1 = ngày đầu); muốn mở bài hôm nay thì dùng số ngày hôm nay trong THÔNG TIN NGƯỜI DÙNG. Ngày chưa tới lượt thì ứng dụng mở ở chế độ xem trước và tự báo cho khách.",
        input_schema: {
          type: "object",
          properties: { day: { type: "integer", description: "Số ngày trong lộ trình, từ 1." } },
          required: ["day"],
          additionalProperties: false,
        },
      },
      run: (input: { day?: number }) => {
        const day = asInt(input?.day);
        if (day === null || day < 1 || day > 366) return Promise.resolve("Số ngày không hợp lệ. Hỏi lại khách muốn mở ngày nào.");
        return Promise.resolve(add({ type: "open_day", day }, `Ứng dụng sẽ mở bài ngày ${day} ngay sau câu trả lời của bạn.`));
      },
    },
    {
      definition: {
        name: "log_discomfort",
        description:
          "Ghi mức khó chịu (0–10) khách tự báo cho ngày tập hôm nay, đúng như khi khách kéo thang điểm trong ứng dụng. Nếu hôm nay đã có điểm thì điểm mới thay điểm cũ. Chỉ gọi khi khách nói rõ một con số.",
        input_schema: {
          type: "object",
          properties: { score: { type: "integer", description: "0 = không khó chịu, 10 = rất khó chịu." } },
          required: ["score"],
          additionalProperties: false,
        },
      },
      run: (input: { score?: number }) => {
        const score = asInt(input?.score);
        if (score === null || score < 0 || score > 10) return Promise.resolve("Mức khó chịu phải từ 0 đến 10. Hỏi lại khách con số.");
        return Promise.resolve(add({ type: "log_discomfort", score }, `Ứng dụng sẽ ghi mức khó chịu ${score}/10 cho ngày tập hôm nay.`));
      },
    },
    {
      definition: {
        name: "set_reminder",
        description:
          "Bật, tắt hoặc đổi giờ một trong hai nhắc nhở hằng ngày trên máy của khách. kind: morning = nhắc tập (mặc định buổi sáng), evening = nhắc buổi tối. Khách nói \"nhắc tôi tập lúc X giờ\" mà không nói loại nào thì dùng morning nếu giờ trước 15:00, evening nếu từ 15:00. `time` dạng HH:MM theo 24 giờ; bỏ trống khi chỉ bật hoặc tắt mà không đổi giờ.",
        input_schema: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["morning", "evening"] },
            enabled: { type: "boolean" },
            time: { type: "string", description: "HH:MM, 24 giờ, ví dụ 07:30 hoặc 20:00." },
          },
          required: ["kind", "enabled"],
          additionalProperties: false,
        },
      },
      run: (input: { kind?: string; enabled?: boolean; time?: string }) => {
        const kind = input?.kind === "evening" ? "evening" : input?.kind === "morning" ? "morning" : null;
        if (!kind || typeof input?.enabled !== "boolean") return Promise.resolve("Thiếu loại nhắc nhở hoặc bật/tắt.");
        const hasTime = input.time !== undefined && input.time !== null && String(input.time).trim() !== "";
        const time = hasTime ? normalizeTime(input.time) : null;
        if (hasTime && !time) return Promise.resolve("Giờ không hợp lệ. Hỏi lại khách giờ muốn nhắc (ví dụ 20:00).");
        const what = kind === "morning" ? "nhắc tập" : "nhắc buổi tối";
        const done = !input.enabled
          ? `Ứng dụng sẽ tắt ${what}.`
          : `Ứng dụng sẽ bật ${what}${time ? ` lúc ${time}` : ""}. Nếu máy chưa cho phép thông báo, ứng dụng sẽ hỏi quyền.`;
        return Promise.resolve(add({ type: "set_reminder", kind, enabled: input.enabled, time }, done));
      },
    },
    {
      definition: {
        name: "log_water",
        description:
          "Ghi số cốc nước khách uống hôm nay. mode add: cộng thêm `cups` cốc vào số đã ghi (\"tôi vừa uống 1 cốc\"); mode set: đặt tổng số cốc hôm nay bằng `cups` (\"hôm nay tôi uống 5 cốc rồi\").",
        input_schema: {
          type: "object",
          properties: {
            cups: { type: "integer", description: "Số cốc, 0–20." },
            mode: { type: "string", enum: ["add", "set"] },
          },
          required: ["cups", "mode"],
          additionalProperties: false,
        },
      },
      run: (input: { cups?: number; mode?: string }) => {
        const cups = asInt(input?.cups);
        const mode = input?.mode === "set" ? "set" : input?.mode === "add" ? "add" : null;
        if (cups === null || cups < 0 || cups > 20 || !mode || (mode === "add" && cups === 0)) {
          return Promise.resolve("Số cốc không hợp lệ. Hỏi lại khách đã uống mấy cốc.");
        }
        return Promise.resolve(add({ type: "log_water", cups, mode }, mode === "add" ? `Ứng dụng sẽ cộng thêm ${cups} cốc nước cho hôm nay.` : `Ứng dụng sẽ ghi hôm nay đã uống ${cups} cốc nước.`));
      },
    },
  ];
}
