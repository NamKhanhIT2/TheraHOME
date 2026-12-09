"use client";

import { useEffect, useRef, useState } from "react";

/* Gương mặt trợ lý (cô y tá) — dịch từ
 * TheraHOME-APP/src/components/home/MascotFace.tsx.
 *
 * App không vẽ mặt bằng SVG: nó cắt từ hai tấm sprite 3×3
 * (assets/mascot/nurse-directions.webp — cột là quay trái/thẳng/phải, hàng là
 * ngước/ngang/cúi; nurse-reactions.webp — chớp mắt, tim, lấp lánh, ngạc nhiên,
 * mắt sao, ngượng, buồn ngủ, cười). Web dùng đúng hai tấm đó
 * (public/home/nurse-*.webp), gắn cả hai cùng lúc và đổi bằng opacity để phản
 * ứng đầu tiên không nháy trắng lúc ảnh giải mã.
 *
 * Thứ tự ưu tiên như app: đang giữ → phản ứng với sự kiện thật → quay đầu về
 * chỗ vừa chạm → vòng nhàn rỗi (chớp, liếc, lấp lánh; tối thì ngủ gật, xong
 * lộ trình thì ăn mừng), cộng nhịp thở chậm. Giảm chuyển động thì đứng yên
 * nhìn thẳng.
 *
 * Mascot sống ở thanh tab (TroLy.tsx), còn sự kiện thì ở Home, nên Home báo
 * qua CustomEvent trên window — xem `nhacMascot`, `datTamTrangMascot`,
 * `nhinVeMascot` bên dưới. (09/12/2026) */

export type MascotCueKind = "pleased" | "excited" | "surprise" | "laugh" | "love";
/** `token` để cùng một phản ứng bắn được hai lần liền (hai cốc nước). */
export type MascotCue = { kind: MascotCueKind; token: number };
export type MascotMood = "default" | "night" | "celebrating";

type O = { sheet: "directions" | "reactions"; row: number; col: number };

const THANG: O = { sheet: "directions", row: 1, col: 1 };
const PU = {
  blink: { row: 0, col: 0 },
  love: { row: 0, col: 1 },
  delight: { row: 0, col: 2 },
  surprise: { row: 1, col: 0 },
  excited: { row: 1, col: 1 },
  pleased: { row: 1, col: 2 },
  sleepy: { row: 2, col: 0 },
  laugh: { row: 2, col: 2 },
} as const;
const GIU_MS: Record<MascotCueKind, number> = { pleased: 1200, excited: 2200, surprise: 1500, laugh: 1800, love: 1800 };
const VUNG_CHET = 28;
const LIEC_MS = 1600;

/* ---------- kênh sự kiện từ Home ---------------------------------------- */

const SK_CUE = "th:mascot-cue";
const SK_MOOD = "th:mascot-mood";
const SK_LOOK = "th:mascot-look";
let tamTrangCuoi: MascotMood = "default";
let demCue = 0;

/** Một phản ứng với sự kiện thật (uống nước, đạt mục tiêu, xong buổi…). */
export function nhacMascot(kind: MascotCueKind) {
  demCue += 1;
  window.dispatchEvent(new CustomEvent<MascotCue>(SK_CUE, { detail: { kind, token: demCue } }));
}
/** Tâm trạng nền của vòng nhàn rỗi. Giữ lại giá trị cuối cho mascot gắn sau. */
export function datTamTrangMascot(mood: MascotMood) {
  tamTrangCuoi = mood;
  window.dispatchEvent(new CustomEvent<MascotMood>(SK_MOOD, { detail: mood }));
}
/** Quay đầu về điểm vừa chạm (toạ độ cửa sổ). */
export function nhinVeMascot(x: number, y: number) {
  window.dispatchEvent(new CustomEvent<{ x: number; y: number }>(SK_LOOK, { detail: { x, y } }));
}

function huong(dx: number, dy: number): O {
  return {
    sheet: "directions",
    col: dx < -VUNG_CHET ? 0 : dx > VUNG_CHET ? 2 : 1,
    row: dy < -VUNG_CHET ? 0 : dy > VUNG_CHET ? 2 : 1,
  };
}

function useGiamChuyenDong() {
  const [giam, setGiam] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const doi = () => setGiam(mq.matches);
    doi();
    mq.addEventListener("change", doi);
    return () => mq.removeEventListener("change", doi);
  }, []);
  return giam;
}

export function MascotFace({
  size,
  excited = false,
  cue = null,
  mood,
}: {
  size: number;
  excited?: boolean;
  cue?: MascotCue | null;
  mood?: MascotMood;
}) {
  const giam = useGiamChuyenDong();
  const [nhanRoi, setNhanRoi] = useState<O>(THANG);
  const [phanUng, setPhanUng] = useState<O | null>(null);
  const [nhin, setNhin] = useState<O | null>(null);
  // Giá trị Home đã báo trước khi mascot này gắn (chỉ ảnh hưởng vòng nhàn
  // rỗi chạy trong effect, nên không lệch hydrate).
  const [tamTrangSk, setTamTrangSk] = useState<MascotMood>(() => tamTrangCuoi);
  const tamTrang = mood ?? tamTrangSk;
  const ref = useRef<HTMLDivElement>(null);

  const chay = (c: MascotCue | null) => {
    if (!c) return undefined;
    const t0 = setTimeout(() => setPhanUng({ sheet: "reactions", ...PU[c.kind] }), 0);
    const t = setTimeout(() => setPhanUng(null), GIU_MS[c.kind]);
    return () => {
      clearTimeout(t0);
      clearTimeout(t);
    };
  };

  // Phản ứng truyền qua prop (nếu có).
  const cueKind = cue?.kind;
  const cueToken = cue?.token;
  useEffect(() => chay(cueKind && cueToken != null ? { kind: cueKind, token: cueToken } : null), [cueKind, cueToken]);

  // Phản ứng, tâm trạng và cái liếc báo từ Home.
  useEffect(() => {
    let huyCue: (() => void) | undefined;
    let tLiec: ReturnType<typeof setTimeout> | undefined;
    const onCue = (e: Event) => {
      huyCue?.();
      huyCue = chay((e as CustomEvent<MascotCue>).detail);
    };
    const onMood = (e: Event) => setTamTrangSk((e as CustomEvent<MascotMood>).detail);
    const onLook = (e: Event) => {
      const el = ref.current;
      if (!el) return;
      const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail;
      const r = el.getBoundingClientRect();
      setNhin(huong(x - (r.left + r.width / 2), y - (r.top + r.height / 2)));
      clearTimeout(tLiec);
      tLiec = setTimeout(() => setNhin(null), LIEC_MS);
    };
    window.addEventListener(SK_CUE, onCue);
    window.addEventListener(SK_MOOD, onMood);
    window.addEventListener(SK_LOOK, onLook);
    return () => {
      huyCue?.();
      clearTimeout(tLiec);
      window.removeEventListener(SK_CUE, onCue);
      window.removeEventListener(SK_MOOD, onMood);
      window.removeEventListener(SK_LOOK, onLook);
    };
  }, []);

  // Vòng nhàn rỗi: mỗi 1,6–4,2 s một động tác ngẫu nhiên, nghiêng theo tâm trạng.
  useEffect(() => {
    if (giam) return;
    let huy = false;
    let t: ReturnType<typeof setTimeout> | undefined;
    let ve: ReturnType<typeof setTimeout> | undefined;
    const quayVe = (sau: number) => {
      ve = setTimeout(() => !huy && setNhanRoi(THANG), sau);
    };
    const liec = () => {
      setNhanRoi({ sheet: "directions", row: Math.random() < 0.3 ? 0 : 1, col: Math.random() < 0.5 ? 0 : 2 });
      quayVe(900);
    };
    const pu = (k: keyof typeof PU, sau: number) => {
      setNhanRoi({ sheet: "reactions", ...PU[k] });
      quayVe(sau);
    };
    const nhip = () => {
      const r = Math.random();
      if (tamTrang === "night") {
        if (r < 0.45) pu("blink", 150);
        else if (r < 0.65) liec();
        else pu("sleepy", 1500);
      } else if (tamTrang === "celebrating") {
        if (r < 0.4) pu("blink", 150);
        else if (r < 0.65) liec();
        else if (r < 0.85) pu("delight", 750);
        else pu("love", 1100);
      } else if (r < 0.55) pu("blink", 150);
      else if (r < 0.88) liec();
      else pu("delight", 750);
      hen();
    };
    const hen = () => {
      t = setTimeout(nhip, 1600 + Math.random() * 2600);
    };
    hen();
    return () => {
      huy = true;
      clearTimeout(t);
      clearTimeout(ve);
    };
  }, [tamTrang, giam]);

  let hien: O = giam ? THANG : nhanRoi;
  if (excited) hien = { sheet: "reactions", ...PU.excited };
  else if (phanUng) hien = phanUng;
  else if (nhin) hien = nhin;

  const lop = (sheet: O["sheet"], du: { row: number; col: number }) => {
    const bat = hien.sheet === sheet;
    const o = bat ? hien : du;
    return (
      <span
        aria-hidden
        className="absolute inset-0"
        style={{
          backgroundImage: `url(/home/nurse-${sheet}.webp)`,
          backgroundSize: "300% 300%",
          backgroundPosition: `${o.col * 50}% ${o.row * 50}%`,
          opacity: bat ? 1 : 0,
        }}
      />
    );
  };

  return (
    <div
      ref={ref}
      style={{
        width: size,
        height: size,
        // Nhấn giữ: bật lên 12% bằng lò xo (damping 11, stiffness 260).
        transform: excited && !giam ? "scale(1.12)" : "scale(1)",
        transition: giam ? "none" : "transform 0.28s cubic-bezier(0.34, 1.8, 0.64, 1)",
      }}
    >
      {/* Nhịp thở: cả ô (kể cả khung cắt) phình 3,5% và nhích lên 1,2px,
          qua lại mỗi 2,2 s — như liveStyle của app. */}
      <span
        className="relative block size-full overflow-hidden"
        style={giam ? undefined : { animation: "th-tho 2.2s ease-in-out infinite alternate" }}
      >
        {lop("directions", THANG)}
        {lop("reactions", PU.blink)}
      </span>
      <style>{`@keyframes th-tho{from{transform:scale(1) translateY(0)}to{transform:scale(1.035) translateY(-1.2px)}}`}</style>
    </div>
  );
}
