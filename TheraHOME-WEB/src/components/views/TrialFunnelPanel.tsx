"use client";

// The free-trial funnel from the app (2026-11-30): how many people reach
// each step, from signing up without a device to placing an order. One RPC
// call when the panel opens, with no polling.
import { useEffect, useState } from "react";
import { fetchTrialFunnel, type TrialFunnelStep } from "@/lib/db";

const STEP_LABEL: Record<string, string> = {
  signed_up_not_activated: "Đăng ký nhưng chưa kích hoạt",
  trial_tapped: "Bấm \"Dùng thử\"",
  neck_check_done: "Làm bài kiểm tra cổ",
  trial_day_1: "Tập xong ngày 1",
  trial_day_3: "Tập xong ngày 3",
  trial_day_7: "Tập xong ngày 7",
  final_check_done: "Kiểm tra lại cổ (ngày 7)",
  buy_tapped: "Bấm đặt máy",
  order_placed: "Đặt hàng COD",
  activated_after_trial: "Kích hoạt máy sau khi thử",
};

const RANGES = [7, 30, 90] as const;

export function TrialFunnelPanel() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [steps, setSteps] = useState<TrialFunnelStep[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchTrialFunnel(days)
      .then((rows) => {
        if (alive) setSteps(rows);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [days]);

  const top = Math.max(1, ...(steps ?? []).map((s) => s.people));

  return (
    <div style={{ background: "var(--bg-card)", borderRadius: 16, padding: 22, boxShadow: "var(--shadow-card)", marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16, color: "var(--text-primary)" }}>Phễu dùng thử miễn phí (app)</div>
          <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>Số người ở từng bước, chỉ tính tài khoản khách</div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {RANGES.map((range) => (
            <button
              key={range}
              onClick={() => {
                setFailed(false);
                setDays(range);
              }}
              style={{
                border: "1px solid var(--border-input)",
                background: range === days ? "var(--color-primary-tint-10)" : "none",
                color: range === days ? "var(--color-primary)" : "var(--text-secondary)",
                borderRadius: 8,
                padding: "5px 10px",
                fontFamily: "var(--font-family)",
                fontWeight: 600,
                fontSize: 12.5,
                cursor: "pointer",
              }}
            >
              {range} ngày
            </button>
          ))}
        </div>
      </div>

      {failed ? (
        <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "14px 0" }}>Chưa tải được số liệu phễu.</div>
      ) : !steps ? (
        <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "14px 0" }}>Đang tải…</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
          {steps.map((s) => (
            <div key={s.step} style={{ display: "grid", gridTemplateColumns: "minmax(150px, 220px) 1fr 48px", alignItems: "center", gap: 10 }}>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{STEP_LABEL[s.step] ?? s.step}</div>
              <div style={{ height: 10, borderRadius: 5, background: "var(--bg-card-alt)", overflow: "hidden" }}>
                <div style={{ width: `${(s.people / top) * 100}%`, height: "100%", background: "var(--color-primary)", borderRadius: 5 }} />
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", textAlign: "right" }}>{s.people.toLocaleString("vi-VN")}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
