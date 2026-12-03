"use client";

// Admin → AI: the assistant's knowledge base (RAG, 2026-12-03).
//
// - "Hỏi thử": ask the assistant like a customer and see what it searched,
//   what it found and what it answered. Nothing is saved.
// - "Kho kiến thức": entries the assistant searches. Only "Đã duyệt"
//   (published) ones are used; "Chờ duyệt" holds drafts typed here or
//   suggested every Monday from support chats; "Lưu trữ" is out of use.
// - "AI chưa trả lời được": questions the assistant reported it could not
//   answer from the knowledge base. Add an entry, then mark it handled.
import { useCallback, useEffect, useState } from "react";
import { Badge, GhostBtn, PillTabs, PrimaryBtn, SectionCard } from "@/components/ui/primitives";
import { pushToast } from "@/components/ui/Toast";
import {
  fetchAIKnowledge,
  fetchAIKnowledgeGaps,
  resolveAIKnowledgeGap,
  saveAIKnowledge,
  setAIKnowledgeStatus,
  testAIKnowledge,
  type AIKnowledgeEntry,
  type AIKnowledgeGap,
  type AIKnowledgeStatus,
  type AIKnowledgeTestResult,
} from "@/lib/db";

const SOURCE_LABEL: Record<string, string> = {
  prompt: "Hướng dẫn gốc",
  faq: "Câu hỏi thường gặp",
  article: "Bài viết",
  product: "Sản phẩm",
  support: "Học từ CSKH",
  manual: "Nhập tay",
};

const inputStyle = {
  width: "100%",
  border: "1px solid var(--border-input)",
  borderRadius: 10,
  padding: "10px 12px",
  fontFamily: "var(--font-family)",
  fontSize: 13.5,
  lineHeight: 1.55,
  boxSizing: "border-box" as const,
};

interface Draft {
  id?: string;
  title: string;
  body: string;
}

export function AIKnowledgePanel() {
  const [tab, setTab] = useState<AIKnowledgeStatus>("published");
  const [entries, setEntries] = useState<AIKnowledgeEntry[] | null>(null);
  const [draftCount, setDraftCount] = useState(0);
  const [gaps, setGaps] = useState<AIKnowledgeGap[] | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<AIKnowledgeTestResult | null>(null);

  const load = useCallback(() => {
    fetchAIKnowledge(tab)
      .then(setEntries)
      .catch(() => pushToast("Không thể tải kho kiến thức"));
    fetchAIKnowledge("draft")
      .then((rows) => setDraftCount(rows.length))
      .catch(() => undefined);
    fetchAIKnowledgeGaps()
      .then(setGaps)
      .catch(() => pushToast("Không thể tải danh sách câu chưa trả lời được"));
  }, [tab]);

  useEffect(load, [load]);

  async function save(publish: boolean) {
    if (!editing || saving) return;
    if (!editing.title.trim() || !editing.body.trim()) return pushToast("Cần có cả câu hỏi/tiêu đề và nội dung");
    setSaving(true);
    try {
      await saveAIKnowledge({ ...editing, publish });
      pushToast(publish ? "Đã lưu và duyệt — Trợ lý AI dùng được ngay" : "Đã lưu nháp");
      setEditing(null);
      load();
    } catch {
      pushToast("Không thể lưu mục kiến thức");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(id: string, status: AIKnowledgeStatus) {
    try {
      await setAIKnowledgeStatus(id, status);
      pushToast(status === "published" ? "Đã duyệt" : status === "archived" ? "Đã lưu trữ" : "Đã chuyển về nháp");
      load();
    } catch {
      pushToast("Không thể đổi trạng thái");
    }
  }

  async function resolveGap(id: string) {
    const prev = gaps;
    setGaps((list) => (list ?? []).filter((gap) => gap.id !== id));
    try {
      await resolveAIKnowledgeGap(id);
    } catch {
      pushToast("Không thể đánh dấu đã xử lý");
      setGaps(prev);
    }
  }

  async function runTest() {
    const q = question.trim();
    if (!q || testing) return;
    setTesting(true);
    setResult(null);
    try {
      setResult(await testAIKnowledge(q));
    } catch {
      pushToast("Không hỏi thử được — kiểm tra lại kết nối");
    } finally {
      setTesting(false);
    }
  }

  return (
    <>
      <SectionCard title="Hỏi thử Trợ lý AI">
        <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 10 }}>
          Hỏi như một khách hàng để xem Trợ lý AI tìm thấy gì trong kho kiến thức và trả lời ra sao. Không lưu lại, không tính vào lượt chat của ai.
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runTest()}
            placeholder="Ví dụ: may ko len nguon thi lam sao"
            style={inputStyle}
          />
          <PrimaryBtn icon="send" onClick={runTest} disabled={testing}>{testing ? "Đang hỏi..." : "Hỏi thử"}</PrimaryBtn>
        </div>
        {result ? (
          <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ background: "var(--color-primary-tint-10)", borderRadius: 12, padding: 14, fontSize: 13.5, lineHeight: 1.6, whiteSpace: "pre-wrap", color: "var(--text-primary)" }}>
              {result.answer ?? "Trợ lý AI không trả lời được (lỗi kết nối tới Claude)."}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.6 }}>
              {result.searches.length === 0 ? (
                <div>Không tra cứu kho kiến thức cho câu này.</div>
              ) : (
                result.searches.map((s, i) => (
                  <div key={i}>
                    <b>Tìm “{s.query}”</b> → {s.titles.length ? s.titles.join(" · ") : "không thấy mục nào"}
                  </div>
                ))
              )}
              {result.gaps.length ? <div style={{ color: "var(--error)" }}>Sẽ báo thiếu kiến thức: {result.gaps.join(" · ")}</div> : null}
            </div>
          </div>
        ) : null}
      </SectionCard>

      <SectionCard
        title="Kho kiến thức của Trợ lý AI"
        action={<PrimaryBtn icon="plus" onClick={() => setEditing({ title: "", body: "" })}>Thêm mục</PrimaryBtn>}
      >
        <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
          Trợ lý AI tìm trong các mục <b>Đã duyệt</b> trước khi trả lời khách. Mỗi mục nên là một chủ đề: tiêu đề viết như câu khách hay hỏi, nội dung là câu trả lời đầy đủ. Mỗi sáng thứ Hai, các mục <b>Học từ CSKH</b> được gợi ý từ hội thoại hỗ trợ tuần trước — đọc kỹ rồi mới duyệt.
        </div>

        {editing ? (
          <div style={{ border: "1px solid var(--border-input)", borderRadius: 12, padding: 14, marginBottom: 14, display: "flex", flexDirection: "column", gap: 8 }}>
            <input
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              placeholder="Câu hỏi / tiêu đề, ví dụ: Máy không bật được thì làm sao?"
              style={{ ...inputStyle, fontWeight: 600 }}
            />
            <textarea
              value={editing.body}
              onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              placeholder="Câu trả lời đầy đủ cho mọi khách. Không ghi thông tin cá nhân."
              style={{ ...inputStyle, minHeight: 140, resize: "vertical" }}
            />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <GhostBtn onClick={() => setEditing(null)}>Huỷ</GhostBtn>
              <GhostBtn onClick={() => save(false)} disabled={saving}>Lưu nháp</GhostBtn>
              <PrimaryBtn onClick={() => save(true)} disabled={saving}>{saving ? "Đang lưu..." : "Lưu và duyệt"}</PrimaryBtn>
            </div>
          </div>
        ) : null}

        <PillTabs
          options={[["published", "Đã duyệt"], ["draft", `Chờ duyệt${draftCount ? ` (${draftCount})` : ""}`], ["archived", "Lưu trữ"]]}
          value={tab}
          onChange={(value) => {
            setEntries(null);
            setTab(value);
          }}
        />

        {entries === null ? (
          <div style={{ color: "var(--text-secondary)", padding: "12px 0" }}>Đang tải...</div>
        ) : entries.length === 0 ? (
          <div style={{ color: "var(--text-secondary)", padding: "12px 0" }}>Chưa có mục nào.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {entries.map((entry, i) => (
              <div key={entry.id} style={{ padding: "12px 0", borderTop: i > 0 ? "1px solid var(--divider)" : "none" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setOpen(open === entry.id ? null : entry.id)}
                    style={{ flex: 1, textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "var(--font-family)" }}
                  >
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)", lineHeight: 1.5 }}>{entry.title}</div>
                    <div style={{ marginTop: 4 }}>
                      <Badge color="var(--text-secondary)" bg="var(--divider)">{SOURCE_LABEL[entry.source] ?? entry.source}</Badge>
                    </div>
                  </button>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <GhostBtn onClick={() => setEditing({ id: entry.id, title: entry.title, body: entry.body })}>Sửa</GhostBtn>
                    {entry.status === "draft" ? <PrimaryBtn onClick={() => changeStatus(entry.id, "published")}>Duyệt</PrimaryBtn> : null}
                    {entry.status === "archived" ? (
                      <GhostBtn onClick={() => changeStatus(entry.id, "draft")}>Khôi phục</GhostBtn>
                    ) : (
                      <GhostBtn color="var(--error)" onClick={() => changeStatus(entry.id, "archived")}>Lưu trữ</GhostBtn>
                    )}
                  </div>
                </div>
                {open === entry.id || entry.status === "draft" ? (
                  <div style={{ marginTop: 8, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                    {entry.body}
                    {entry.reviewNote ? (
                      <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: "var(--warning-tint)", color: "var(--text-primary)" }}>
                        <b>Căn cứ:</b> {entry.reviewNote}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title={`AI chưa trả lời được${gaps?.length ? ` (${gaps.length})` : ""}`}>
        <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
          Các câu khách hỏi mà kho kiến thức chưa có câu trả lời. Thêm một mục kiến thức rồi bấm “Đã xử lý”.
        </div>
        {gaps === null ? (
          <div style={{ color: "var(--text-secondary)", padding: "12px 0" }}>Đang tải...</div>
        ) : gaps.length === 0 ? (
          <div style={{ color: "var(--text-secondary)", padding: "12px 0" }}>Chưa có câu nào.</div>
        ) : (
          gaps.map((gap, i) => (
            <div key={gap.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderTop: i > 0 ? "1px solid var(--divider)" : "none" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, color: "var(--text-primary)" }}>{gap.question}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{new Date(gap.createdAt).toLocaleString("vi-VN")}</div>
              </div>
              <GhostBtn onClick={() => setEditing({ title: gap.question, body: "" })}>Thêm kiến thức</GhostBtn>
              <GhostBtn onClick={() => resolveGap(gap.id)}>Đã xử lý</GhostBtn>
            </div>
          ))
        )}
      </SectionCard>
    </>
  );
}
