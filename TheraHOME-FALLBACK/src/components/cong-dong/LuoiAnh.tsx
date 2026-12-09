/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { laVideo, MAU } from "./chung";

/** = MediaGrid + CommunityPostImage (src/components/community/MediaGrid.tsx):
 * một khung cố định 4:5 dù có bao nhiêu ảnh — 1 ảnh phủ khung, 2 ảnh hai cột,
 * 3 ảnh một cao trái + hai chồng phải, 4+ là 2×2 và ô cuối phủ "+N". Bấm ô
 * nào mở trình xem toàn màn hình ở đúng ô đó (CommunityMediaViewer).
 * Video phát bằng thẻ <video> của trình duyệt, không tự phát. (09/12/2026) */
export function LuoiAnh({ media, feed = media, poster = [] }: { media: string[]; feed?: string[]; poster?: string[] }) {
  const [xem, setXem] = useState<number | null>(null);
  if (!media.length) return null;

  const o = (i: number, phu?: number) => {
    const url = media[i];
    return (
      <div key={i} className="relative min-h-0 min-w-0 flex-1 overflow-hidden" style={{ background: MAU.noi }}>
        {laVideo(url) ? (
          <video src={url} poster={poster[i] || undefined} controls playsInline preload="metadata" className="absolute inset-0 size-full object-cover" onClick={(e) => e.stopPropagation()} />
        ) : (
          <button
            type="button"
            aria-label="Xem ảnh"
            className="absolute inset-0"
            onClick={(e) => {
              e.stopPropagation();
              setXem(i);
            }}
          >
            <img src={feed[i] || url} alt="" loading="lazy" className="size-full object-cover" onError={(e) => { if (e.currentTarget.src !== url) e.currentTarget.src = url; }} />
          </button>
        )}
        {phu ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-[24px] font-bold text-white" style={{ background: "rgba(10,20,36,0.55)" }}>
            +{phu}
          </div>
        ) : null}
      </div>
    );
  };

  let noiDung: React.ReactNode;
  if (media.length === 1) noiDung = o(0);
  else if (media.length === 2) noiDung = <div className="flex flex-1 gap-[2px]">{o(0)}{o(1)}</div>;
  else if (media.length === 3)
    noiDung = (
      <div className="flex flex-1 gap-[2px]">
        {o(0)}
        <div className="flex flex-1 flex-col gap-[2px]">{o(1)}{o(2)}</div>
      </div>
    );
  else
    noiDung = (
      <div className="flex flex-1 flex-col gap-[2px]">
        <div className="flex flex-1 gap-[2px]">{o(0)}{o(1)}</div>
        <div className="flex flex-1 gap-[2px]">{o(2)}{o(3, media.length > 4 ? media.length - 4 : undefined)}</div>
      </div>
    );

  return (
    <>
      <div className="mt-[10px] flex w-full overflow-hidden rounded-[14px]" style={{ aspectRatio: "4 / 5", background: MAU.noi }}>
        {noiDung}
      </div>
      {xem != null ? <TrinhXem media={media} batDau={xem} dong={() => setXem(null)} /> : null}
    </>
  );
}

/** Trình xem toàn màn hình: ảnh GỐC (không phải bản thu nhỏ của bảng tin). */
function TrinhXem({ media, batDau, dong }: { media: string[]; batDau: number; dong: () => void }) {
  const [i, setI] = useState(batDau);
  useEffect(() => {
    const phim = (e: KeyboardEvent) => {
      if (e.key === "Escape") dong();
      if (e.key === "ArrowRight") setI((v) => Math.min(media.length - 1, v + 1));
      if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener("keydown", phim);
    return () => window.removeEventListener("keydown", phim);
  }, [dong, media.length]);
  const url = media[i];
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black" onClick={(e) => { e.stopPropagation(); dong(); }}>
      {laVideo(url) ? (
        <video src={url} controls autoPlay playsInline className="max-h-full max-w-full" onClick={(e) => e.stopPropagation()} />
      ) : (
        <img src={url} alt="" className="max-h-full max-w-full object-contain" />
      )}
      <button type="button" aria-label="Đóng" onClick={(e) => { e.stopPropagation(); dong(); }} className="absolute top-[max(16px,env(safe-area-inset-top))] right-4 grid size-10 place-items-center rounded-full" style={{ background: "rgba(255,255,255,0.16)" }}>
        <Icon name="x" size={20} color="#fff" />
      </button>
      {media.length > 1 ? (
        <>
          {i > 0 ? (
            <button type="button" aria-label="Trước" onClick={(e) => { e.stopPropagation(); setI(i - 1); }} className="absolute left-3 grid size-10 place-items-center rounded-full" style={{ background: "rgba(255,255,255,0.16)" }}>
              <Icon name="chevron-left" size={22} color="#fff" />
            </button>
          ) : null}
          {i < media.length - 1 ? (
            <button type="button" aria-label="Sau" onClick={(e) => { e.stopPropagation(); setI(i + 1); }} className="absolute right-3 grid size-10 place-items-center rounded-full" style={{ background: "rgba(255,255,255,0.16)" }}>
              <Icon name="chevron-right" size={22} color="#fff" />
            </button>
          ) : null}
          <div className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] text-[13px] text-white/80">
            {i + 1}/{media.length}
          </div>
        </>
      ) : null}
    </div>
  );
}
