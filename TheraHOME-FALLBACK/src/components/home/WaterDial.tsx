"use client";

import { useEffect, useRef, useState } from "react";
import { Reveal } from "./Reveal";
import { G } from "./mau";
import s from "./home.module.css";

/* Thẻ "Uống nước" của Home v3. Dịch từ
 * TheraHOME-APP/src/components/home/{WaterDial.tsx, WaterGlassFace.tsx}:
 * hai núm kim loại hai bên, cái ly ở giữa dâng nước bằng lò xo (damping 17,
 * stiffness 140, mass 0.9) khi thẻ đã vào khung nhìn, dòng "còn N cốc",
 * công tắc nhắc uống nước, một đường tóc dưới cùng.
 *
 * Số cốc do HomeV3 giữ (lạc quan) và đổi ngay khung hình bấm (quy tắc 16).
 * (09/12/2026) */

const GIOT = "M100,40 C100,40 89,53.5 89,61 A11,11 0 0,0 111,61 C111,53.5 100,40 100,40 Z";

function DauGiot({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={(size * 36) / 26} viewBox="87 38 26 36" aria-hidden>
      <path d={GIOT} fill={color} />
    </svg>
  );
}

function Num({ loai, tat, nhan, onClick }: { loai: "tru" | "cong"; tat: boolean; nhan: string; onClick: () => void }) {
  const size = 52;
  const net = 2;
  const r = (size - net) / 2 - 1;
  const chuVi = Math.PI * 2 * r;
  const ho = chuVi * 0.055;
  const gach = chuVi / 4 - ho;
  const glyph = size * 0.3;
  return (
    <button
      type="button"
      aria-label={nhan}
      disabled={tat}
      onClick={onClick}
      className="relative grid shrink-0 place-items-center transition-transform active:scale-[0.94]"
      style={{ width: size, height: size, opacity: tat ? 0.32 : 1 }}
    >
      <svg width={size} height={size} aria-hidden>
        <defs>
          <linearGradient id={`mat${loai}`} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor={loai === "cong" ? G.dialBlueLight : "#20262C"} />
            <stop offset="1" stopColor={loai === "cong" ? G.dialBlueDeep : "#0A0D11"} />
          </linearGradient>
          {/* Kim loại chải: sáng trên-trái, tối dưới-phải, ánh thứ hai ở 3/4 vòng. */}
          <linearGradient id={`vanh${loai}`} x1="0.1" y1="0" x2="0.9" y2="1">
            <stop offset="0" stopColor={G.dialMetalHi} />
            <stop offset="0.3" stopColor={G.dialMetalMid} />
            <stop offset="0.55" stopColor={G.dialMetalLo} />
            <stop offset="0.8" stopColor={G.dialMetalMid} />
            <stop offset="1" stopColor={G.dialMetalLo} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r - 1} fill={`url(#mat${loai})`} />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#vanh${loai})`}
            strokeWidth={net}
            strokeDasharray={`${gach} ${ho}`}
            strokeDashoffset={gach / 2}
          />
        </g>
      </svg>
      <svg width={glyph} height={glyph} viewBox="0 0 24 24" aria-hidden className="pointer-events-none absolute">
        <line x1="4" y1="12" x2="20" y2="12" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" />
        {loai === "cong" && <line x1="12" y1="4" x2="12" y2="20" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" />}
      </svg>
    </button>
  );
}

/** Lò xo withSpring của Reanimated, chạy bằng rAF. Đứng ở 0 cho tới khi
 * `active`; bật Giảm chuyển động thì nhảy thẳng tới đích. */
function useLoXo(dich: number, active: boolean) {
  const [v, setV] = useState(0);
  const st = useRef({ x: 0, vt: 0, raf: 0, t: 0 });
  useEffect(() => {
    if (!active) return;
    const s0 = st.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      s0.x = dich;
      s0.vt = 0;
      s0.raf = requestAnimationFrame(() => setV(dich));
      return () => cancelAnimationFrame(s0.raf);
    }
    const k = 140;
    const c = 17;
    const m = 0.9;
    cancelAnimationFrame(s0.raf);
    s0.t = 0;
    const buoc = (now: number) => {
      const dt = Math.min(0.032, s0.t ? (now - s0.t) / 1000 : 1 / 60);
      s0.t = now;
      // Chia nhỏ bước cho ổn định.
      for (let i = 0; i < 4; i++) {
        const a = (-k * (s0.x - dich) - c * s0.vt) / m;
        s0.vt += (a * dt) / 4;
        s0.x += (s0.vt * dt) / 4;
      }
      if (Math.abs(s0.x - dich) < 0.0005 && Math.abs(s0.vt) < 0.001) {
        s0.x = dich;
        s0.vt = 0;
        setV(dich);
        return;
      }
      setV(s0.x);
      s0.raf = requestAnimationFrame(buoc);
    };
    s0.raf = requestAnimationFrame(buoc);
    return () => cancelAnimationFrame(s0.raf);
  }, [dich, active]);
  return v;
}

function MatLy({ cups, goal, tien }: { cups: number; goal: number; tien: number }) {
  const f = Math.max(0, Math.min(1, tien));
  const muc = 130 - f * 99;
  const nuoc = `M46 ${muc} C68 ${muc - 2} 132 ${muc + 2} 154 ${muc} L150 137 L50 137 Z`;
  const mat = `M46 ${muc} C68 ${muc - 7} 132 ${muc - 7} 154 ${muc} C132 ${muc + 5} 68 ${muc + 5} 46 ${muc} Z`;
  const an = f < 0.005 ? 0 : 1;
  const vach = Math.min(12, Math.max(0, goal));
  const ho = vach > 1 ? Math.min(16, 142 / (vach - 1)) : 0;
  const dau = 100 - ((vach - 1) * ho) / 2;

  return (
    <svg viewBox="0 0 200 200" aria-hidden style={{ width: "clamp(130px, calc(100% - 164px), 176px)", height: "auto", aspectRatio: "1", flexShrink: 0, display: "block" }}>
      <defs>
        <clipPath id="longLy">
          <path d="M47 25 L153 25 L145 126 Q143 131 100 132 Q57 131 55 126 Z" />
        </clipPath>
        <linearGradient id="thanhLy" x1="0" y1="0.3" x2="1" y2="0.4">
          <stop offset="0" stopColor="#E8F7FF" stopOpacity={0.68} />
          <stop offset="0.12" stopColor="#8ECFFF" stopOpacity={0.18} />
          <stop offset="0.32" stopColor="#D5ECFF" stopOpacity={0.025} />
          <stop offset="0.72" stopColor="#99C8EA" stopOpacity={0.04} />
          <stop offset="0.90" stopColor="#D8F1FF" stopOpacity={0.32} />
          <stop offset="1" stopColor="#F4FCFF" stopOpacity={0.76} />
        </linearGradient>
        <linearGradient id="nuocLy" x1="0.1" y1="0" x2="0.92" y2="1">
          <stop offset="0" stopColor="#68C9FF" stopOpacity={0.82} />
          <stop offset="0.28" stopColor="#177FCB" stopOpacity={0.64} />
          <stop offset="0.64" stopColor="#0B558F" stopOpacity={0.78} />
          <stop offset="1" stopColor="#249FE4" stopOpacity={0.85} />
        </linearGradient>
        <linearGradient id="anhNuoc" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ECFAFF" stopOpacity={0.34} />
          <stop offset="0.17" stopColor="#B5EBFF" stopOpacity={0.06} />
          <stop offset="0.65" stopColor="#FFFFFF" stopOpacity={0} />
          <stop offset="0.91" stopColor="#C5F1FF" stopOpacity={0.15} />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity={0.32} />
        </linearGradient>
        <linearGradient id="canhLy" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F6FCFF" stopOpacity={0.86} />
          <stop offset="0.42" stopColor="#8AC9F2" stopOpacity={0.28} />
          <stop offset="1" stopColor="#EBF8FF" stopOpacity={0.78} />
        </linearGradient>
        <linearGradient id="dayLy" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ECFFF" stopOpacity={0.3} />
          <stop offset="0.62" stopColor="#E6F7FF" stopOpacity={0.82} />
          <stop offset="1" stopColor="#7CBDE6" stopOpacity={0.34} />
        </linearGradient>
        <radialGradient id="sangChan" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#31B9FF" stopOpacity={0.27} />
          <stop offset="1" stopColor="#31B9FF" stopOpacity={0} />
        </radialGradient>
      </defs>

      <ellipse cx="100" cy="137" rx="59" ry="12" fill="url(#sangChan)" />
      <path d="M42 22 L52 126 Q53 138 100 139 Q147 138 148 126 L158 22 Z" fill="url(#thanhLy)" />
      <g clipPath="url(#longLy)">
        <path d={nuoc} fill="url(#nuocLy)" opacity={an} />
        <path d={nuoc} fill="url(#anhNuoc)" opacity={an} />
        <path d={mat} fill="#B5E8FF" fillOpacity={0.2} stroke="#B5E8FF" strokeWidth={1.7} opacity={an} />
        <path d={mat} fill="none" stroke="#F4FCFF" strokeOpacity={0.66} strokeWidth={0.7} opacity={an} />
        <path d="M56 28 L62 126" stroke="#E9F8FF" strokeWidth={7} strokeOpacity={0.16} />
        <path d="M139 27 L143 121" stroke="#DCF4FF" strokeWidth={5} strokeOpacity={0.12} />
      </g>
      <path d="M42 22 L52 126 Q53 138 100 139 Q147 138 148 126 L158 22" fill="none" stroke="url(#canhLy)" strokeWidth={2.6} />
      <path d="M47 25 L55 125 Q58 131 100 132 Q142 131 145 125 L153 25" fill="none" stroke="#B8E6FF" strokeOpacity={0.56} strokeWidth={1.1} />
      <path d="M52 124 Q57 137 100 137 Q143 137 148 124 L146 134 Q139 144 100 144 Q61 144 54 134 Z" fill="url(#dayLy)" />
      <ellipse cx="100" cy="135" rx="45" ry="5.2" fill="none" stroke="#F5FCFF" strokeOpacity={0.78} strokeWidth={1.9} />
      <ellipse cx="100" cy="22" rx="58" ry="7.4" fill="#071C2D" fillOpacity={0.32} stroke="#DDF5FF" strokeOpacity={0.88} strokeWidth={1.6} />
      <ellipse cx="100" cy="23.5" rx="52.5" ry="4.9" fill="none" stroke="#75CFFF" strokeOpacity={0.58} strokeWidth={1.2} />
      <path d="M46 20 Q64 11 99 15" fill="none" stroke="#FFFFFF" strokeOpacity={0.82} strokeWidth={1.1} strokeLinecap="round" />
      <path d="M117 15 Q144 16 155 21" fill="none" stroke="#D8F3FF" strokeOpacity={0.58} strokeWidth={1} strokeLinecap="round" />

      <text x="100" y="169" textAnchor="middle" fill="#F7FBFF" fontSize="21" fontWeight="700">
        {`${cups} / ${goal} cốc`}
      </text>
      {Array.from({ length: vach }, (_, i) => {
        const x = dau + i * ho;
        return (
          <path
            key={i}
            d={`M${x} 179 C${x - 1.5} 181 ${x - 3.5} 184 ${x - 3.5} 186 A3.5 3.5 0 0 0 ${x + 3.5} 186 C${x + 3.5} 184 ${x + 1.5} 181 ${x} 179 Z`}
            fill={i < cups ? "#35BAFF" : "#486680"}
            opacity={i < cups ? 1 : 0.7}
          />
        );
      })}
    </svg>
  );
}

export function WaterDial({ cups, goal, active, onSet }: { cups: number; goal: number; active: boolean; onSet: (n: number) => void }) {
  const tien = useLoXo(goal > 0 ? Math.max(0, Math.min(1, cups / goal)) : 0, active);
  const du = cups >= goal;
  const con = Math.max(0, goal - cups);
  const buoc = (n: number) => {
    const k = Math.max(0, Math.min(goal, n));
    if (k !== cups) onSet(k);
  };

  return (
    <div className="pt-[2px] pb-[2px]">
      <Reveal className="flex items-center justify-between">
        <div className="flex items-center gap-[8px]">
          <DauGiot size={17} color={G.dialBlue} />
          <span className="text-[18px] font-bold leading-[24px] tracking-[-0.2px] text-white">Uống nước</span>
        </div>
        <span className="text-[14px] leading-[19px]" style={{ color: G.textFaint }}>
          Mục tiêu {goal} cốc
        </span>
      </Reveal>

      <Reveal className="mt-[10px] flex items-center justify-between">
        <Num loai="tru" tat={cups <= 0} nhan="Bớt một cốc" onClick={() => buoc(cups - 1)} />
        <MatLy cups={cups} goal={goal} tien={tien} />
        <Num loai="cong" tat={du} nhan="Thêm một cốc" onClick={() => buoc(cups + 1)} />
      </Reveal>

      <Reveal>
        <p className={`${s.so} mt-[12px] text-center text-[14px] leading-[19px]`} style={{ color: G.textMuted }} aria-live="polite">
          {du ? "Bạn đã đạt mục tiêu hôm nay" : `Còn ${con} cốc để đạt mục tiêu`}
        </p>
      </Reveal>

      {/* Nhắc uống nước là thông báo đặt trên máy (expo-notifications) — trình
          duyệt không lên lịch được, nên giữ hàng và nói nó nằm trong app. */}
      <Reveal className="mt-[14px] flex items-center justify-between py-[2px]">
        <span className="text-[14px] leading-[19px]" style={{ color: G.textMuted }}>
          Nhắc tôi uống nước
        </span>
        <span className="text-[12px] font-medium leading-[17px]" style={{ color: G.textFaint }}>
          Có trong app
        </span>
      </Reveal>

      {/* Đường tóc, không chữ (quy tắc 28). */}
      <Reveal className="mt-[16px]">
        <div className="h-px scale-y-50" style={{ background: G.hairline }} />
      </Reveal>
    </div>
  );
}
