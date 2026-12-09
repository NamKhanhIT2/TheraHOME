"use client";

import { useEffect, useState } from "react";
import { G } from "./mau";

/* Cung tiến độ của hero. Dịch từ TheraHOME-APP/src/components/home/ArcGauge.tsx:
 * một lát 70° rất phẳng của vòng tròn lớn, nét mảnh sáng dần từ đuôi tới đầu,
 * bốn hạt trang trí phía trên, nhãn 0 và tổng ngày xoay theo cung. Vẽ cung
 * bằng cách dời dash offset, lấp đầy một lần trong 1,2 s sau 120 ms.
 * (09/12/2026) */

const W = 340;
const CX = W / 2;
const CY = 210;
const R = 175;
const A0 = -125;
const A1 = -55;
const CAO = 80;
const NANG = -18;
const DAI = Math.round((R * (A1 - A0) * Math.PI) / 1.8) / 100;

function diem(goc: number, r = R): [number, number] {
  const rad = (goc * Math.PI) / 180;
  // Làm tròn: Math.cos của Node và của trình duyệt lệch ở chữ số cuối, đủ để
  // React báo hydrate lệch thuộc tính `d`.
  const tron = (v: number) => Math.round(v * 100) / 100;
  return [tron(CX + r * Math.cos(rad)), tron(CY + r * Math.sin(rad))];
}
const [X0, Y0] = diem(A0);
const [X1, Y1] = diem(A1);
const CUNG = `M${X0},${Y0} A${R},${R} 0 0 1 ${X1},${Y1}`;
const HAT = [0.16, 0.36, 0.58, 0.78].map((f) => diem(A0 + (A1 - A0) * f, R + 12));
const [N0X, N0Y] = diem(A0 - 4.5, R - 2);
const [N1X, N1Y] = diem(A1 + 4.5, R - 2);

export function ArcGauge({ value, max }: { value: number; max: number }) {
  const dich = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  // Bắt đầu rỗng rồi mới đặt đích, để cung thật sự chạy (app đợi 120 ms).
  const [tien, setTien] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setTien(dich), 120);
    return () => clearTimeout(t);
  }, [dich]);

  return (
    <svg width="100%" height={CAO} viewBox={`0 0 ${W} ${CAO}`} aria-hidden style={{ display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id="arcFade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0.08} />
          <stop offset="0.3" stopColor="#fff" stopOpacity={0.28} />
          <stop offset="0.56" stopColor="#fff" stopOpacity={0.58} />
          <stop offset="0.78" stopColor="#fff" stopOpacity={0.94} />
          <stop offset="1" stopColor="#fff" stopOpacity={1} />
        </linearGradient>
      </defs>
      <g transform={`translate(0 ${NANG})`}>
        <path d={CUNG} fill="none" stroke={G.gaugeTrack} strokeWidth={0.75} strokeLinecap="round" opacity={0.34} />
        <path
          d={CUNG}
          fill="none"
          stroke="url(#arcFade)"
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeDasharray={`${DAI} ${DAI}`}
          strokeDashoffset={DAI * (1 - tien)}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-[1200ms] motion-safe:ease-[cubic-bezier(0.3,0.7,0.2,1)]"
        />
        {HAT.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={1.35} fill="#fff" opacity={0.64} />
        ))}
        {max > 0 && (
          <>
            <text x={N0X} y={N0Y} fontSize={11} fill={G.textSoft} textAnchor="middle" transform={`rotate(${A0 - 4.5 + 90} ${N0X} ${N0Y})`}>
              0
            </text>
            <text x={N1X} y={N1Y} fontSize={11} fill={G.textSoft} textAnchor="middle" transform={`rotate(${A1 + 4.5 + 90} ${N1X} ${N1Y})`}>
              {max}
            </text>
          </>
        )}
      </g>
    </svg>
  );
}
