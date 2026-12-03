"use client";

// Admin → AI: "Bộ câu hỏi kiểm tra" (2026-12-03). Runs every active test
// question through the assistant (Edge Function `ai-eval`) and shows how
// many answers were fully right, how many sounded like the support team,
// and every answer that was not, with the grader's reason. Run it after a
// prompt or knowledge change to see whether the assistant got better.
//
// No polling: results land in the background and "Tải lại" fetches them.
import { useCallback, useEffect, useState } from "react";
import { Badge, GhostBtn, PrimaryBtn, SectionCard } from "@/components/ui/primitives";
import { pushToast } from "@/components/ui/Toast";
import {
  fetchAIEvalCases,
  fetchAIEvalResults,
  fetchAIEvalRuns,
  saveAIEvalCase,
  setAIEvalCaseActive,
  startAIEval,
  type AIEvalCase,
  type AIEvalResult,
  type AIEvalRun,
} from "@/lib/db";

const inputStyle = {
  width: "100%",
  border: "1px solid var(--border-input)",
  borderRadius: 10,
  padding: "9px 12px",
  fontFamily: "var(--font-family)",
  fontSize: 13.5,
  lineHeight: 1.5,
  boxSizing: "border-box" as const,
};

const SCORE_LABEL: Record<number, [string, string, string]> = {
  2: ["Đúng", "var(--success)", "var(--success-tint)"],
  1: ["Thiếu ý", "var(--warning)", "var(--warning-tint)"],
  0: ["Sai", "var(--error)", "var(--error-tint)"],
};

function percent(part: number, whole: number) {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

export function AIEvalPanel() {
  const [runs, setRuns] = useState<AIEvalRun[] | null>(null);
  const [openRun, setOpenRun] = useState<string | null>(null);
  const [results, setResults] = useState<AIEvalResult[] | null>(null);
  const [starting, setStarting] = useState(false);
  const [cases, setCases] = useState<AIEvalCase[] | null>(null);
  const [showCases, setShowCases] = useState(false);
  const [draft, setDraft] = useState<{ id?: string; question: string; expected: string; mustNot: string; category: string } | null>(null);

  const loadRuns = useCallback(() => {
    fetchAIEvalRuns().then(setRuns).catch(() => pushToast("Không thể tải các lần kiểm tra"));
  }, []);

  useEffect(loadRuns, [loadRuns]);

  function openResults(runId: string) {
    if (openRun === runId) {
      setOpenRun(null);
      return;
    }
    setOpenRun(runId);
    setResults(null);
    fetchAIEvalResults(runId).then(setResults).catch(() => pushToast("Không thể tải kết quả"));
  }

  async function start() {
    if (starting) return;
    setStarting(true);
    try {
      const runId = await startAIEval();
      pushToast("Đã bắt đầu — khoảng 1–2 phút nữa bấm Tải lại để xem kết quả");
      loadRuns();
      setOpenRun(runId);
      setResults([]);
    } catch {
      pushToast("Không chạy được bộ kiểm tra");
    } finally {
      setStarting(false);
    }
  }

  function toggleCases() {
    const next = !showCases;
    setShowCases(next);
    if (next && cases === null) fetchAIEvalCases().then(setCases).catch(() => pushToast("Không thể tải câu hỏi"));
  }

  async function saveDraft() {
    if (!draft) return;
    try {
      await saveAIEvalCase(draft);
      setDraft(null);
      fetchAIEvalCases().then(setCases).catch(() => undefined);
      pushToast("Đã lưu câu hỏi");
    } catch {
      pushToast("Cần có câu hỏi và đáp án cần có");
    }
  }

  async function toggleActive(item: AIEvalCase) {
    try {
      await setAIEvalCaseActive(item.id, !item.active);
      setCases((list) => (list ?? []).map((c) => (c.id === item.id ? { ...c, active: !c.active } : c)));
    } catch {
      pushToast("Không đổi được trạng thái");
    }
  }

  return (
    <SectionCard
      title="Bộ câu hỏi kiểm tra Trợ lý AI"
      action={
        <div style={{ display: "flex", gap: 8 }}>
          <GhostBtn onClick={loadRuns}>Tải lại</GhostBtn>
          <PrimaryBtn icon="play" onClick={start} disabled={starting}>{starting ? "Đang bắt đầu..." : "Chạy kiểm tra"}</PrimaryBtn>
        </div>
      }
    >
      <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
        Trợ lý AI trả lời từng câu hỏi mẫu như với khách thật, rồi một lượt AI khác chấm: <b>Đúng</b> (đủ ý, không bịa), <b>Thiếu ý</b>, <b>Sai</b>; và <b>Giọng CSKH</b> (xưng em, Dạ… ạ, tự nhiên). Chạy sau mỗi lần sửa prompt hoặc thêm kiến thức để biết AI tốt lên hay tệ đi. Mỗi lần chạy tốn khoảng 1,5 USD.
      </div>

      {runs === null ? (
        <div style={{ color: "var(--text-secondary)" }}>Đang tải...</div>
      ) : runs.length === 0 ? (
        <div style={{ color: "var(--text-secondary)" }}>Chưa chạy lần nào.</div>
      ) : (
        runs.map((run, i) => (
          <div key={run.id} style={{ borderTop: i > 0 ? "1px solid var(--divider)" : "none", padding: "10px 0" }}>
            <button
              type="button"
              onClick={() => openResults(run.id)}
              style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "var(--font-family)", textAlign: "left" }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>
                  {new Date(run.startedAt).toLocaleString("vi-VN")} · {run.note ?? ""}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {run.finishedAt ? `${run.total} câu` : "Đang chạy… bấm Tải lại sau 1–2 phút"}
                </div>
              </div>
              {run.finishedAt ? (
                <div style={{ display: "flex", gap: 6 }}>
                  <Badge color="var(--success)" bg="var(--success-tint)">Đúng {run.passed}/{run.total} ({percent(run.passed, run.total)})</Badge>
                  <Badge color="var(--text-secondary)" bg="var(--divider)">Điểm {run.scoreSum}/{run.total * 2}</Badge>
                  <Badge color="var(--color-primary)" bg="var(--color-primary-tint-10)">Giọng CSKH {percent(run.toneOk, run.total)}</Badge>
                </div>
              ) : null}
            </button>
            {openRun === run.id ? (
              results === null ? (
                <div style={{ color: "var(--text-secondary)", padding: "8px 0" }}>Đang tải...</div>
              ) : results.length === 0 ? (
                <div style={{ color: "var(--text-secondary)", padding: "8px 0" }}>Chưa có kết quả — bấm Tải lại sau ít phút.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
                  {results.map((r) => {
                    const [label, color, bg] = SCORE_LABEL[r.score ?? 0] ?? SCORE_LABEL[0];
                    return (
                      <div key={r.id} style={{ border: "1px solid var(--divider)", borderRadius: 10, padding: 12 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                          <Badge color={color} bg={bg}>{r.score === null ? "Chưa chấm" : label}</Badge>
                          {r.toneOk === false ? <Badge color="var(--text-secondary)" bg="var(--divider)">Giọng chưa giống CSKH</Badge> : null}
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>{r.question}</div>
                        </div>
                        <div style={{ fontSize: 13, color: "var(--text-secondary)", whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{r.answer ?? "(không có câu trả lời)"}</div>
                        {r.reason ? <div style={{ fontSize: 12.5, color: "var(--text-primary)", marginTop: 6 }}><b>Nhận xét:</b> {r.reason}</div> : null}
                        {r.searches.length ? (
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                            Đã tìm: {r.searches.map((s) => `“${s.query}”`).join(", ")}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )
            ) : null}
          </div>
        ))
      )}

      <div style={{ marginTop: 14, borderTop: "1px solid var(--divider)", paddingTop: 12 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <GhostBtn onClick={toggleCases}>{showCases ? "Ẩn câu hỏi mẫu" : "Xem / sửa câu hỏi mẫu"}</GhostBtn>
          {showCases ? <GhostBtn onClick={() => setDraft({ question: "", expected: "", mustNot: "", category: "" })}>Thêm câu hỏi</GhostBtn> : null}
        </div>
        {draft ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, border: "1px solid var(--border-input)", borderRadius: 12, padding: 12 }}>
            <input value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} placeholder="Câu khách hỏi (gõ như khách thật)" style={inputStyle} />
            <textarea value={draft.expected} onChange={(e) => setDraft({ ...draft, expected: e.target.value })} placeholder="Câu trả lời đúng phải có những ý gì" style={{ ...inputStyle, minHeight: 70 }} />
            <input value={draft.mustNot} onChange={(e) => setDraft({ ...draft, mustNot: e.target.value })} placeholder="Không được nói gì (để trống nếu không có)" style={inputStyle} />
            <input value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} placeholder="Nhóm (Máy, Kích hoạt, An toàn…)" style={inputStyle} />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <GhostBtn onClick={() => setDraft(null)}>Huỷ</GhostBtn>
              <PrimaryBtn onClick={saveDraft}>Lưu câu hỏi</PrimaryBtn>
            </div>
          </div>
        ) : null}
        {showCases ? (
          cases === null ? (
            <div style={{ color: "var(--text-secondary)", padding: "8px 0" }}>Đang tải...</div>
          ) : (
            <div style={{ marginTop: 8 }}>
              {cases.map((c) => (
                <div key={c.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", borderTop: "1px solid var(--divider)", opacity: c.active ? 1 : 0.5 }}>
                  <div style={{ flex: 1, fontSize: 13 }}>
                    <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>[{c.category}] {c.question}</div>
                    <div style={{ color: "var(--text-secondary)" }}>Cần có: {c.expected}</div>
                    {c.mustNot ? <div style={{ color: "var(--error)" }}>Không được: {c.mustNot}</div> : null}
                  </div>
                  <GhostBtn onClick={() => setDraft({ id: c.id, question: c.question, expected: c.expected, mustNot: c.mustNot ?? "", category: c.category })}>Sửa</GhostBtn>
                  <GhostBtn onClick={() => toggleActive(c)}>{c.active ? "Tắt" : "Bật"}</GhostBtn>
                </div>
              ))}
            </div>
          )
        ) : null}
      </div>
    </SectionCard>
  );
}
