"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Reveal } from "./Reveal";
import { G, painColor, painScaleColors } from "./mau";
import s from "./home.module.css";

/* Biểu đồ mức khó chịu của Home v3. Dịch từ
 * TheraHOME-APP/src/components/home/GlassPainCard.tsx (+ src/lib/smoothPath.ts):
 * cửa sổ 7/14 ngày, trục 0–10 đứng yên bên trái, đường cong màu theo điểm,
 * vùng tô dịu, nhãn "N<ngày>". Hơn 7 điểm thì các điểm cách nhau 48px và
 * vùng vẽ cuộn ngang, cuộn sẵn về cuối. (09/12/2026) */

const KHOANG = [7, 14] as const;
const H = 210;
const TRUC = 34;
const LE = 24;
const TREN = 30;
const DUOI = 28;
const CAO_VE = H - TREN - DUOI;
const CACH = 48;
const DAY = TREN + CAO_VE;
const VUNG = [
  { o: 0, c: "#EF2A5C", a: 0.4 },
  { o: 0.24, c: "#B72A7A", a: 0.34 },
  { o: 0.5, c: "#7032B5", a: 0.28 },
  { o: 0.74, c: "#3A47D8", a: 0.2 },
  { o: 1, c: "#17287D", a: 0.08 },
];
const MOC = [0, 2, 4, 6, 8, 10];

function duongMem(p: [number, number][]): string {
  if (p.length < 2) return "";
  let d = `M ${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    d += ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6}, ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export function GlassPainCard({ data }: { data: { day: number; score: number }[] }) {
  const [khoang, setKhoang] = useState<number>(7);
  const [moMenu, setMoMenu] = useState(false);
  const [rong, setRong] = useState(320);
  const plotRef = useRef<HTMLDivElement>(null);
  const cuonRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Chạm bất kỳ đâu ngoài menu thì đóng, như Modal của app. Không dùng một
  // lớp phủ `fixed`: hàng Reveal có transform nên `fixed` chỉ phủ được hàng đó.
  useEffect(() => {
    if (!moMenu) return;
    const dong = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMoMenu(false);
    };
    document.addEventListener("pointerdown", dong);
    return () => document.removeEventListener("pointerdown", dong);
  }, [moMenu]);

  const n = Math.min(khoang, data.length);
  const cuaSo = data.slice(data.length - n);
  const rongVe = Math.max(40, rong - TRUC);
  const cuon = cuaSo.length > 7;
  const rongNoiDung = cuon ? LE * 2 + CACH * (cuaSo.length - 1) : rongVe;
  const plotW = Math.max(40, rongNoiDung - LE * 2);
  const diem: [number, number][] = cuaSo.map((e, i) => [
    cuon ? LE + i * CACH : LE + (plotW * (i + 0.5)) / cuaSo.length,
    TREN + CAO_VE * (1 - e.score / 10),
  ]);
  const duong = duongMem(diem);
  const coDiem = cuaSo.length > 0;
  const vung = diem.length >= 2 ? `${duong} L ${diem[diem.length - 1][0]} ${DAY} L ${diem[0][0]} ${DAY} Z` : "";

  useLayoutEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setRong(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [coDiem]);

  useEffect(() => {
    const el = cuonRef.current;
    if (el) el.scrollLeft = cuon ? el.scrollWidth : 0;
  }, [rongNoiDung, cuon]);

  const nhanDai = (mau: string, chu: string) => (
    <span className={`${s.motDong} min-w-0 shrink text-[12px] font-medium leading-[17px]`} style={{ color: mau }}>
      {chu}
    </span>
  );
  const cham = <span className="text-[12px] font-medium leading-[17px]" style={{ color: G.textFaint }}>•</span>;

  return (
    <div className="pt-[2px] pb-[2px]">
      {/* z-10: mỗi hàng Reveal mang transform nên là một lớp xếp chồng riêng;
          không nâng lên thì menu 7/14 ngày bị hàng biểu đồ bên dưới đè. */}
      <Reveal className="relative z-10 flex items-center gap-[6px] px-[4px]">
        <div className="flex min-w-0 flex-1 items-center gap-[6px]">
          {nhanDai(painScaleColors.low, "Nhẹ (0–3)")}
          {cham}
          {nhanDai(painScaleColors.mid, "Vừa (4–7)")}
          {cham}
          {nhanDai(painScaleColors.high, "Khó chịu (8–10)")}
        </div>
        {cuaSo.length > 0 && (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-expanded={moMenu}
              onClick={() => setMoMenu((m) => !m)}
              className="flex items-center gap-[3px] text-[12px] font-medium leading-[17px] text-white"
            >
              {khoang} ngày
              <Icon name="chevron-down" size={14} color={G.link} strokeWidth={2.2} />
            </button>
            {moMenu && (
                <div
                  role="menu"
                  className="absolute right-0 top-[calc(100%+8px)] z-50 w-[104px] overflow-hidden rounded-[12px] border"
                  style={{ background: G.menu, borderColor: G.hairline }}
                >
                  {KHOANG.map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="menuitemradio"
                      aria-checked={k === khoang}
                      onClick={() => {
                        setKhoang(k);
                        setMoMenu(false);
                      }}
                      className="flex min-h-[40px] w-full items-center px-[12px] text-left text-[14px] leading-[19px] text-white"
                      style={k === khoang ? { background: G.surfaceNavActive } : undefined}
                    >
                      {k} ngày
                    </button>
                  ))}
                </div>
            )}
          </div>
        )}
      </Reveal>

      {cuaSo.length === 0 ? (
        <Reveal className="flex flex-col items-center gap-[7px] px-[12px] py-[24px]">
          <span className="mb-[4px] grid size-[42px] place-items-center rounded-[14px]" style={{ background: G.surfaceInset }}>
            <Icon name="activity" size={20} color={G.accent} strokeWidth={2} />
          </span>
          <p className="text-center text-[16px] font-semibold leading-[23px] text-white">Bắt đầu theo dõi từ hôm nay</p>
          <p className="text-center text-[14px] leading-[19px]" style={{ color: G.textMuted }}>
            Ghi nhận mức độ khó chịu sau mỗi buổi tập để thấy tiến trình của bạn tại đây.
          </p>
        </Reveal>
      ) : (
        <div ref={plotRef} className="mt-[6px] flex overflow-hidden">
          <Reveal arrive={false} className="relative z-[2] shrink-0" style={{ width: TRUC, height: DAY + 8 }}>
            <svg width={TRUC} height={DAY + 8} aria-hidden>
              {MOC.map((m) => {
                const y = TREN + CAO_VE * (1 - m / 10);
                return (
                  <text key={m} x={TRUC - 8} y={y + 4} textAnchor="end" fontSize={11.5} fill={G.textSoft}>
                    {m}
                  </text>
                );
              })}
              <line x1={TRUC - 1} x2={TRUC - 1} y1={TREN} y2={DAY} stroke={G.axis} />
            </svg>
          </Reveal>

          <div className="relative min-w-0 flex-1 overflow-hidden">
            <svg width={rongVe} height={DAY + 8} aria-hidden className="pointer-events-none absolute left-0 top-0">
              {MOC.map((m) => {
                const y = TREN + CAO_VE * (1 - m / 10);
                return <line key={m} x1={0} x2={rongVe} y1={y} y2={y} stroke={G.gridLine} strokeDasharray="3 4" />;
              })}
              <line x1={0} x2={rongVe} y1={DAY} y2={DAY} stroke={G.axis} />
            </svg>

            <div ref={cuonRef} className={cuon ? s.cuonNgang : "overflow-hidden"}>
              <div className="relative" style={{ width: rongNoiDung }}>
                <Reveal>
                  <svg width={rongNoiDung} height={DAY + 2} aria-label="Biểu đồ mức khó chịu" role="img" style={{ display: "block" }}>
                    <defs>
                      <linearGradient id="painLine" x1="0" y1={TREN} x2="0" y2={DAY} gradientUnits="userSpaceOnUse">
                        {Array.from({ length: 11 }, (_, i) => 10 - i).map((sc) => (
                          <stop key={sc} offset={(10 - sc) / 10} stopColor={painColor(sc)} />
                        ))}
                      </linearGradient>
                      <linearGradient id="painArea" x1="0" y1={TREN} x2="0" y2={DAY} gradientUnits="userSpaceOnUse">
                        {VUNG.map((v) => (
                          <stop key={v.o} offset={v.o} stopColor={v.c} stopOpacity={v.a} />
                        ))}
                      </linearGradient>
                    </defs>
                    {diem.map(([x], i) => (
                      <line key={i} x1={x} x2={x} y1={TREN} y2={DAY} stroke={G.gridLineFaint} strokeDasharray="3 4" />
                    ))}
                    {/* Một điểm lẻ không có đường cong; đường thả xuống trục nối nó với ngày. */}
                    {diem.length === 1 && (
                      <line
                        x1={diem[0][0]}
                        x2={diem[0][0]}
                        y1={diem[0][1] + 10}
                        y2={DAY}
                        stroke={painColor(cuaSo[0].score)}
                        strokeWidth={1.5}
                        strokeDasharray="4 5"
                        strokeLinecap="round"
                      />
                    )}
                    {vung && <path d={vung} fill="url(#painArea)" />}
                    {duong && <path d={duong} fill="none" stroke="url(#painLine)" strokeWidth={2.8} strokeLinecap="round" />}
                    {diem.map(([x, y], i) => (
                      <g key={i}>
                        <circle cx={x} cy={y} r={5.5} fill={G.scrim} stroke={painColor(cuaSo[i].score)} strokeWidth={2.5} />
                        <text x={x} y={y - 12} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">
                          {cuaSo[i].score}
                        </text>
                      </g>
                    ))}
                  </svg>
                </Reveal>
                <Reveal arrive={false} className="relative" style={{ height: DUOI - 2 }}>
                  {diem.map(([x], i) => (
                    <span
                      key={cuaSo[i].day}
                      className="absolute top-[3px] w-[44px] text-center text-[11.5px] leading-[16px]"
                      style={{ left: x - 22, color: G.textSoft }}
                    >
                      N{cuaSo[i].day}
                    </span>
                  ))}
                </Reveal>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
