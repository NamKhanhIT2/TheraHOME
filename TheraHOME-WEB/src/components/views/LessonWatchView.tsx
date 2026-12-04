"use client";

// Theo dõi xem bài — how much of the roadmap's lesson videos customers
// actually watch (owner, 2026-12-04: "trên admin web theo dõi được người
// dùng có xem được nhiều không").
//
// Only the lessons that play from Mux (VN, days 1–7) are measured: the app
// records which 10-second slices of those videos were played
// (public.day_video_watch). A day counts as done after 5 minutes watched.
//
// Three questions, top to bottom:
//   1. Are lessons being watched at all, and for long enough?  (cards)
//   2. Which day loses people, and where inside a lesson do they stop?
//      (per-day table → minute-by-minute drop-off for the chosen day)
//   3. Who in particular is falling behind?  (customer list with a dot per
//      day and a one-word verdict CSKH can act on)
//
// Every number is computed in the database (lesson_watch_* functions) and
// fetched once per filter change — no polling.
import { useEffect, useMemo, useState } from "react";
import { TableShell } from "@/components/ui/TableShell";
import { Badge, GhostBtn, PillTabs, SectionCard, StatCard } from "@/components/ui/primitives";
import { pushToast } from "@/components/ui/Toast";
import {
  fetchLessonDropoff,
  fetchLessonWatchCustomers,
  fetchLessonWatchOverview,
  type LessonWatchCustomer,
  type LessonWatchDay,
} from "@/lib/db";

const RANGES: Array<["7" | "30" | "90", string]> = [
  ["7", "7 ngày"],
  ["30", "30 ngày"],
  ["90", "90 ngày"],
];
const PAGE = 50;
const REQUIRED_SEC = 300;

function clock(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

function pct(part: number, whole: number) {
  return whole > 0 ? Math.round((100 * part) / whole) : 0;
}

function shortDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** A small horizontal bar with the number beside it. */
function RatioCell({ part, whole, color = "var(--color-primary)" }: { part: number; whole: number; color?: string }) {
  const p = pct(part, whole);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 120 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 3, background: "var(--bg-card-alt)", overflow: "hidden" }}>
        <div style={{ width: `${p}%`, height: "100%", background: color, borderRadius: 3 }} />
      </div>
      <div style={{ fontSize: 12.5, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
        {part}/{whole} · <b style={{ color: "var(--text-primary)" }}>{p}%</b>
      </div>
    </div>
  );
}

/** The one-word verdict per customer — what CSKH should do about them. */
function verdict(c: LessonWatchCustomer): { label: string; color: string; bg: string } {
  if (c.lessonsAvailable === 0) return { label: "Chưa tới bài", color: "var(--text-secondary)", bg: "var(--bg-card-alt)" };
  if (c.lessonsOpened === 0) return { label: "Chưa xem", color: "var(--error)", bg: "var(--error-tint)" };
  if (c.lessonsCompleted / c.lessonsAvailable >= 0.8) return { label: "Chăm chỉ", color: "var(--success)", bg: "var(--success-tint)" };
  if (c.avgPct < 20) return { label: "Xem lướt", color: "var(--accent-orange)", bg: "var(--accent-orange-tint)" };
  return { label: "Cần nhắc", color: "var(--warning)", bg: "var(--warning-tint)" };
}

/** One dot per lesson day: done (green, darker when ≥90% watched), opened
 * but under 5 minutes (orange), due but never opened (red ring), not due yet
 * (faint). */
function DayDots({ c, days }: { c: LessonWatchCustomer; days: number[] }) {
  return (
    <div style={{ display: "flex", gap: 4 }}>
      {days.map((day) => {
        const w = c.perDay[String(day)];
        const due = day <= c.calendarDay;
        let bg = "transparent";
        let border = "var(--border-light)";
        let title = `Ngày ${day}: chưa tới`;
        if (w) {
          bg = w.done ? (w.pct >= 90 ? "var(--success)" : "var(--success-tint)") : "var(--accent-orange)";
          border = w.done ? "var(--success)" : bg;
          title = `Ngày ${day}: đã xem ${clock(w.sec)} (${w.pct}%) · ${w.sessions} lượt${w.done ? " · hoàn thành" : " · chưa đủ 5 phút"}`;
        } else if (due) {
          border = "var(--error)";
          title = `Ngày ${day}: chưa mở bài`;
        }
        return (
          <div
            key={day}
            title={title}
            style={{ width: 14, height: 14, borderRadius: 7, background: bg, border: `2px solid ${border}`, boxSizing: "border-box" }}
          />
        );
      })}
    </div>
  );
}

function Dropoff({ day, days }: { day: LessonWatchDay; days: number }) {
  // Keyed by what was asked for, so switching day shows "Đang tải…" rather
  // than the previous day's bars under the new day's title.
  const key = `${day.programDayId}:${days}`;
  const [loaded, setLoaded] = useState<{ key: string; rows: { minute: number; viewers: number; total: number }[] } | null>(null);
  const points = loaded?.key === key ? loaded.rows : null;
  useEffect(() => {
    let alive = true;
    fetchLessonDropoff(day.programDayId, days)
      .then((rows) => {
        if (alive) setLoaded({ key: `${day.programDayId}:${days}`, rows });
      })
      .catch(() => pushToast("Không tải được đường bỏ xem"));
    return () => {
      alive = false;
    };
  }, [day.programDayId, days]);

  const total = points?.[0]?.total ?? 0;
  const at = (minute: number) => pct(points?.find((p) => p.minute === minute)?.viewers ?? 0, total);
  const last = points?.length ? points[points.length - 1].minute : 0;

  return (
    <SectionCard title={`Khách dừng xem ở phút nào — Ngày ${day.dayNumber}`}>
      {!points ? (
        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Đang tải…</div>
      ) : total === 0 ? (
        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có ai xem bài này trong khoảng thời gian đã chọn.</div>
      ) : (
        <>
          <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 14 }}>
            Trong {total} khách đã mở bài: <b>{at(5)}%</b> xem tới phút 5, <b>{at(Math.floor(last / 2))}%</b> tới giữa bài, <b>{at(Math.max(0, last - 1))}%</b> tới cuối.
            Cột càng thấp nghĩa là càng nhiều người đã bỏ đi trước phút đó.
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 140, position: "relative" }}>
            {points.map((p) => {
              const h = pct(p.viewers, total);
              return (
                <div
                  key={p.minute}
                  title={`Phút ${p.minute}–${p.minute + 1}: ${p.viewers}/${total} khách (${h}%)`}
                  style={{
                    flex: 1,
                    height: `${Math.max(2, h)}%`,
                    background: p.minute < 5 ? "var(--color-primary-light)" : "var(--color-primary)",
                    borderRadius: "3px 3px 0 0",
                    outline: p.minute === 5 ? "2px solid var(--warning)" : undefined,
                  }}
                />
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--text-muted)", marginTop: 6 }}>
            <span>phút 0</span>
            <span>viền vàng = phút 5 (mốc hoàn thành)</span>
            <span>phút {last}</span>
          </div>
        </>
      )}
    </SectionCard>
  );
}

export function LessonWatchView() {
  const [range, setRange] = useState<"7" | "30" | "90">("30");
  const days = Number(range);
  const [overview, setOverview] = useState<LessonWatchDay[] | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [customers, setCustomers] = useState<LessonWatchCustomer[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");

  // Typing does not query on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q);
      setPage(0);
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let alive = true;
    fetchLessonWatchOverview(days)
      .then((rows) => {
        if (!alive) return;
        setOverview(rows);
        setSelectedDay((cur) => cur ?? rows[0]?.programDayId ?? null);
      })
      .catch(() => pushToast("Không tải được số liệu xem bài"));
    return () => {
      alive = false;
    };
  }, [days]);

  useEffect(() => {
    let alive = true;
    fetchLessonWatchCustomers({ days, search, limit: PAGE, offset: page * PAGE })
      .then(({ rows, total: n }) => {
        if (!alive) return;
        setCustomers(rows);
        setTotal(n);
      })
      .catch(() => pushToast("Không tải được danh sách khách"));
    return () => {
      alive = false;
    };
  }, [days, search, page]);

  const totals = useMemo(() => {
    const rows = overview ?? [];
    const viewers = rows.reduce((a, r) => a + r.viewers, 0);
    const eligible = rows.reduce((a, r) => a + r.eligible, 0);
    return {
      viewers,
      eligible,
      completed: rows.reduce((a, r) => a + r.completed, 0),
      reached90: rows.reduce((a, r) => a + r.reached90, 0),
      avgSec: viewers ? rows.reduce((a, r) => a + r.avgWatchedSec * r.viewers, 0) / viewers : 0,
    };
  }, [overview]);

  const lessonDays = (overview ?? []).map((r) => r.dayNumber);
  const chosen = overview?.find((r) => r.programDayId === selectedDay) ?? null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13.5, color: "var(--text-secondary)", maxWidth: 720 }}>
          Bài video 7 ngày đầu (tiếng Việt, phát từ Mux). Một ngày được tính <b>hoàn thành khi khách xem đủ 5 phút, cộng dồn qua các lần mở bài</b> — không cần xem liền một mạch, xem đoạn nào trước cũng được. Mỗi đoạn chỉ tính một lần: xem lại đúng đoạn đã xem thì không cộng thêm. Chỉ tính tài khoản khách, và chỉ đo được ở bản app có trình phát mới — khách còn dùng bản cũ xem qua YouTube nên chưa có số liệu.
        </div>
        <PillTabs options={RANGES} value={range} onChange={(v) => { setRange(v); setPage(0); }} marginBottom={0} />
      </div>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <StatCard icon="play" label="Lượt mở bài / lượt đến hạn" value={`${totals.viewers} / ${totals.eligible}`} tint="var(--color-primary-tint-10)" />
        <StatCard icon="check" label="Đủ 5 phút (tính là hoàn thành)" value={`${pct(totals.completed, totals.viewers)}%`} tint="var(--success-tint)" />
        <StatCard icon="clock" label="Xem trung bình mỗi lần mở bài" value={clock(totals.avgSec)} tint="var(--warning-tint)" />
        <StatCard icon="star" label="Xem gần hết bài (≥ 90%)" value={`${pct(totals.reached90, totals.viewers)}%`} tint="var(--accent-orange-tint)" />
      </div>

      <SectionCard title="Từng ngày tập">
        {!overview ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Đang tải…</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--text-muted)", fontSize: 12 }}>
                  {["Ngày", "Độ dài", "Khách đã mở / đến hạn", "Đủ 5 phút / đã mở", "TB đã xem", "≥ 50%", "≥ 90%", "Lượt ngồi TB"].map((h) => (
                    <th key={h} style={{ padding: "8px 10px", fontWeight: 600, borderBottom: "1px solid var(--divider)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {overview.map((r) => (
                  <tr
                    key={r.programDayId}
                    onClick={() => setSelectedDay(r.programDayId)}
                    style={{ cursor: "pointer", background: r.programDayId === selectedDay ? "var(--color-primary-tint-05)" : undefined }}
                  >
                    <td style={{ padding: "10px", fontWeight: 700 }}>Ngày {r.dayNumber}</td>
                    <td style={{ padding: "10px", color: "var(--text-secondary)" }}>{r.durationSec ? clock(r.durationSec) : "—"}</td>
                    <td style={{ padding: "10px" }}><RatioCell part={r.viewers} whole={r.eligible} /></td>
                    <td style={{ padding: "10px" }}><RatioCell part={r.completed} whole={r.viewers} color="var(--success)" /></td>
                    <td style={{ padding: "10px", whiteSpace: "nowrap" }}>{clock(r.avgWatchedSec)} <span style={{ color: "var(--text-muted)" }}>({r.avgPct}%)</span></td>
                    <td style={{ padding: "10px" }}>{pct(r.reached50, r.viewers)}%</td>
                    <td style={{ padding: "10px" }}>{pct(r.reached90, r.viewers)}%</td>
                    <td style={{ padding: "10px" }}>{r.avgSessions || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 10 }}>
              &quot;Đến hạn&quot;: khách có ngày đó mở trên lịch trong khoảng thời gian đã chọn. Bấm một dòng để xem khách dừng ở phút nào.
            </div>
          </div>
        )}
      </SectionCard>

      {chosen ? <Dropoff day={chosen} days={days} /> : null}

      <TableShell
        subtitle={`Từng khách — ${total} người`}
        searchPlaceholder="Tìm tên, số điện thoại hoặc email"
        searchValue={q}
        onSearchChange={setQ}
        columns={["Khách", "Ngày lộ trình", `Ngày 1–${lessonDays.length || 7}`, "Đã mở", "Đủ 5 phút", "Tổng đã xem", "TB mỗi bài", "Xem gần nhất", "Đánh giá"]}
      >
        {!customers ? (
          <tr><td colSpan={9} style={{ padding: 20, fontSize: 13, color: "var(--text-muted)" }}>Đang tải…</td></tr>
        ) : customers.length === 0 ? (
          <tr><td colSpan={9} style={{ padding: 20, fontSize: 13, color: "var(--text-muted)" }}>Không có khách phù hợp.</td></tr>
        ) : (
          customers.map((c) => {
            const v = verdict(c);
            return (
              <tr key={c.userId} style={{ borderTop: "1px solid var(--divider)" }}>
                <td style={{ padding: "12px 20px" }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text-primary)" }}>{c.fullName || "Chưa đặt tên"}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{c.contact || "—"}</div>
                </td>
                <td style={{ padding: "12px 10px", fontSize: 13 }}>Ngày {c.calendarDay}</td>
                <td style={{ padding: "12px 10px" }}><DayDots c={c} days={lessonDays.length ? lessonDays : [1, 2, 3, 4, 5, 6, 7]} /></td>
                <td style={{ padding: "12px 10px", fontSize: 13 }}>{c.lessonsOpened}/{c.lessonsAvailable}</td>
                <td style={{ padding: "12px 10px", fontSize: 13 }}>{c.lessonsCompleted}/{c.lessonsAvailable}</td>
                <td style={{ padding: "12px 10px", fontSize: 13 }}>{clock(c.watchedSec)}</td>
                <td style={{ padding: "12px 10px", fontSize: 13 }}>{c.lessonsOpened ? `${c.avgPct}%` : "—"}</td>
                <td style={{ padding: "12px 10px", fontSize: 12.5, color: "var(--text-secondary)" }}>{shortDate(c.lastWatchedAt)}</td>
                <td style={{ padding: "12px 10px" }}><Badge color={v.color} bg={v.bg}>{v.label}</Badge></td>
              </tr>
            );
          })
        )}
      </TableShell>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12.5, color: "var(--text-muted)" }}>
        <div>
          Chấm: <span style={{ color: "var(--success)" }}>●</span> hoàn thành, xem ≥ 90% · <span style={{ color: "var(--success)" }}>◉</span> hoàn thành · <span style={{ color: "var(--accent-orange)" }}>●</span> đã mở, chưa đủ {REQUIRED_SEC / 60} phút ·{" "}
          <span style={{ color: "var(--error)" }}>○</span> đến hạn mà chưa mở · <span>○</span> chưa tới ngày
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <GhostBtn disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Trước</GhostBtn>
          <GhostBtn disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>Sau</GhostBtn>
        </div>
      </div>
    </div>
  );
}
