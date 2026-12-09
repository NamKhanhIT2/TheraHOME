"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { CAM_XUC, MAU, type CamXuc } from "./chung";

/* = ReactionButton + ReactionPicker + reactionPickerGeometry của app.
 * Bấm nhanh: thả/bỏ ❤️. Giữ 380 ms: hiện khay 5 cảm xúc ngay trên điểm
 * chạm; kéo ngón qua khay rồi thả để chọn, hoặc bấm thẳng một emoji.
 * Khay vẽ bằng portal vì thẻ bài có overflow:hidden. (09/12/2026) */

const O = 40, KHE = 8, DEM_NGANG = 12, DEM_DOC = 9;
const RONG = CAM_XUC.length * O + (CAM_XUC.length - 1) * KHE + DEM_NGANG * 2;
const CAO = O + DEM_DOC * 2;

type Khung = { left: number; top: number };

function khungKhay(x: number, y: number): Khung {
  return { left: Math.max(10, Math.min(x - RONG / 2, window.innerWidth - RONG - 10)), top: Math.max(58, y - CAO - 28) };
}

function camXucTai(x: number, y: number, k: Khung): CamXuc | null {
  if (y < k.top - 44 || y > k.top + CAO + 44) return null;
  const rel = Math.max(0, Math.min(RONG - DEM_NGANG * 2 - 1, x - k.left - DEM_NGANG));
  return CAM_XUC[Math.max(0, Math.min(CAM_XUC.length - 1, Math.floor(rel / (O + KHE))))].khoa;
}

export function KhayCamXuc({ khung, sang, chon, dong }: { khung: Khung; sang: CamXuc | null; chon: (c: CamXuc) => void; dong: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[60]" onClick={(e) => { e.stopPropagation(); dong(); }}>
      <div
        role="menu"
        aria-label="Chọn cảm xúc"
        className="khay-cam-xuc absolute flex rounded-full border"
        style={{ left: khung.left, top: khung.top, gap: KHE, padding: `${DEM_DOC}px ${DEM_NGANG}px`, background: MAU.menu, borderColor: MAU.vien, boxShadow: "0 5px 12px rgba(10,20,36,0.18)", animation: "khayVao 180ms ease-out" }}
        onClick={(e) => e.stopPropagation()}
      >
        {CAM_XUC.map((c) => (
          <button
            key={c.khoa}
            type="button"
            role="menuitem"
            aria-label={c.nhan}
            onClick={() => chon(c.khoa)}
            className="grid place-items-center transition-transform duration-150"
            style={{ width: O, height: O, fontSize: 30, lineHeight: 1, transform: sang === c.khoa ? "translateY(-12px) scale(1.45)" : undefined }}
          >
            {c.emoji}
          </button>
        ))}
      </div>
      <style>{`@keyframes khayVao{from{opacity:0;transform:translateY(8px) scale(.85)}to{opacity:1;transform:none}}`}</style>
    </div>,
    document.body,
  );
}

/** Nút trái tim. `nhan` = số thích nằm sát icon, cùng một vùng bấm. */
export function NutCamXuc({ hienTai, nhan, doi }: { hienTai: CamXuc | null; nhan?: string; doi: (c: CamXuc | null) => void }) {
  const [khay, setKhay] = useState<{ khung: Khung; sang: CamXuc | null } | null>(null);
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  const daGiu = useRef(false);
  // Bản sao đồng bộ của `khay` cho các sự kiện con trỏ nối nhau nhanh
  // (move rồi up ngay) — luôn đổi qua datKhay để hai bên không lệch.
  const khayRef = useRef(khay);
  const datKhay = (v: typeof khay) => {
    khayRef.current = v;
    setKhay(v);
  };
  const [nay, setNay] = useState(false);
  const truoc = useRef(hienTai);
  useEffect(() => {
    if (hienTai && hienTai !== truoc.current) {
      setNay(true);
      const t = setTimeout(() => setNay(false), 220);
      truoc.current = hienTai;
      return () => clearTimeout(t);
    }
    truoc.current = hienTai;
  }, [hienTai]);

  const chon = CAM_XUC.find((c) => c.khoa === hienTai);

  function huyHen() {
    if (hen.current) clearTimeout(hen.current);
    hen.current = null;
  }

  return (
    <>
      <button
        type="button"
        aria-label={chon ? `Bạn đã chọn ${chon.nhan}. Nhấn để bỏ, nhấn giữ để đổi cảm xúc.` : "Thả cảm xúc"}
        className={`flex min-h-[44px] items-center select-none ${nhan != null ? "pr-2 pl-[2px]" : "w-11 justify-center"}`}
        style={{ touchAction: "manipulation", WebkitTouchCallout: "none" }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          daGiu.current = false;
          // Giữ con trỏ trên nút để lúc thả (kể cả khi khay đã phủ lên) vẫn về đây.
          e.currentTarget.setPointerCapture(e.pointerId);
          const x = e.clientX, y = e.clientY;
          huyHen();
          hen.current = setTimeout(() => {
            daGiu.current = true;
            datKhay({ khung: khungKhay(x, y), sang: null });
          }, 380);
        }}
        onPointerMove={(e) => {
          const k = khayRef.current;
          if (!k || !daGiu.current) return;
          const s = camXucTai(e.clientX, e.clientY, k.khung);
          if (s !== k.sang) datKhay({ ...k, sang: s });
        }}
        onPointerUp={() => {
          huyHen();
          const k = khayRef.current;
          if (daGiu.current && k?.sang) {
            doi(k.sang);
            datKhay(null);
          }
        }}
        onPointerCancel={huyHen}
        onPointerLeave={() => { if (!daGiu.current) huyHen(); }}
        onClick={(e) => {
          e.stopPropagation();
          if (daGiu.current) return;
          doi(hienTai ? null : "heart");
        }}
      >
        <span className="flex items-center gap-[5px] transition-transform duration-100" style={{ transform: nay ? "scale(1.25)" : undefined }}>
          {chon ? <span className="text-[18px] leading-none">{chon.emoji}</span> : <Icon name="heart" size={21} color={MAU.chuMo} strokeWidth={1.9} />}
          {nhan != null ? <span className="text-[14px] tabular-nums" style={{ color: MAU.chuMo }}>{nhan}</span> : null}
        </span>
      </button>
      {khay ? (
        <KhayCamXuc
          khung={khay.khung}
          sang={khay.sang}
          dong={() => datKhay(null)}
          chon={(c) => {
            doi(c);
            datKhay(null);
          }}
        />
      ) : null}
    </>
  );
}
