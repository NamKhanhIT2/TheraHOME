"use client";

import { useState } from "react";
import { Icon } from "./Icon";
import { MascotFace } from "./MascotFace";

/** Nút mascot cạnh thanh tab + sheet "Bạn muốn trò chuyện với ai?"
 * (AssistantBubble appearance="glass" của app).
 *
 * Trò chuyện cần máy chủ thời gian thực (TheraAI chạy chat-ai-reply trên
 * Supabase, đội hỗ trợ dùng realtime) — bản web chưa có, nên hai lựa chọn
 * hiện đúng như app nhưng chỉ nói rõ là mở trong app. (09/12/2026) */
export function TroLy() {
  const [mo, setMo] = useState(false);
  const [giu, setGiu] = useState(false);
  const [baoApp, setBaoApp] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Trợ lý"
        onClick={() => setMo(true)}
        onPointerDown={() => setGiu(true)}
        onPointerUp={() => setGiu(false)}
        onPointerLeave={() => setGiu(false)}
        className="noi-nen grid size-[60px] shrink-0 place-items-center rounded-full transition-transform active:scale-[0.97]"
      >
        <MascotFace size={46} excited={giu} />
      </button>
      {mo && (
        <div className="fixed inset-0 z-50 flex items-end bg-[rgba(8,10,16,0.6)]" onClick={() => { setMo(false); setBaoApp(false); }}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-auto w-full max-w-[34rem] rounded-t-[22px] border border-hairline bg-[#121A22] px-5 pt-5"
            style={{ paddingBottom: "calc(24px + env(safe-area-inset-bottom))" }}
          >
            <h2 className="mb-3.5 text-xl font-bold">Bạn muốn trò chuyện với ai?</h2>
            <div className="flex flex-col gap-2.5">
              <LuaChon anh="/ai-assistant.webp" ten="TheraAI" phu="Trả lời tức thì, mọi lúc" onClick={() => setBaoApp(true)} />
              <LuaChon
                anh="/therahome-specialist.webp"
                ten="Đội ngũ hỗ trợ TheraHOME"
                phu={<span className="flex items-center gap-1.5 text-faint"><span className="size-1.5 rounded-full bg-faint" />Ngoại tuyến · Phản hồi trong 24h</span>}
                onClick={() => setBaoApp(true)}
              />
            </div>
            {baoApp && (
              <p className="mt-3 rounded-2xl bg-raised p-3 text-sm text-soft">
                Trò chuyện đang chỉ có trong app TheraHOME. Mở app trên điện thoại để nhắn với TheraAI hoặc đội hỗ trợ.
              </p>
            )}
            <button type="button" onClick={() => { setMo(false); setBaoApp(false); }} className="mt-3 w-full py-3 font-semibold text-muted">
              Huỷ
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function LuaChon({ anh, ten, phu, onClick }: { anh: string; ten: string; phu: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-3 rounded-[22px] bg-raised p-3.5 text-left">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={anh} alt="" className="size-10 rounded-full object-cover" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{ten}</div>
        <div className="text-xs text-muted">{phu}</div>
      </div>
      <Icon name="chevron-right" size={16} color="rgba(255,255,255,0.55)" />
    </button>
  );
}
