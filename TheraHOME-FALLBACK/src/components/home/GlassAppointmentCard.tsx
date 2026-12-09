"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Reveal } from "./Reveal";
import { G } from "./mau";
import s from "./home.module.css";

/* Lối vào buổi gặp chuyên viên. Dịch từ
 * TheraHOME-APP/src/components/home/GlassAppointmentCard.tsx: hai trạng thái
 * — đã đặt thì hiện khi nào, với ai và nút "Gọi video"; chưa đặt thì mời đặt.
 *
 * Đặt lịch (open_appointment_slots/book) và cuộc gọi video (LiveKit) đều chỉ
 * có trong app, nên bấm vào chỉ hiện một dòng nói rõ điều đó, cùng cách
 * TroLy.tsx làm với phần trò chuyện. (09/12/2026) */
export function GlassAppointmentCard({ hen }: { hen: { khi: string; phu: string } | null }) {
  const [baoApp, setBaoApp] = useState(false);
  const tieuDe = hen ? "Lịch hẹn sắp tới" : "Gặp chuyên viên";
  return (
    <div>
      <Reveal className="mb-[2px] flex items-center justify-between px-[8px] pt-[4px]">
        <h2 className="text-[18px] font-semibold leading-[24px] tracking-[-0.3px] text-white">{tieuDe}</h2>
        {hen && (
          <button type="button" onClick={() => setBaoApp(true)} className="text-[14px] font-semibold leading-[19px]" style={{ color: G.link }}>
            Xem lịch hẹn
          </button>
        )}
      </Reveal>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setBaoApp(true)}
        onKeyDown={(e) => e.key === "Enter" && setBaoApp(true)}
        aria-label={hen ? `${tieuDe}, ${hen.khi}` : "Đặt lịch gọi video với chuyên viên"}
        className={`${s.bamMo} cursor-pointer px-[8px] transition-opacity`}
      >
        <Reveal className="flex items-center gap-[12px]">
          <span className="grid size-[44px] shrink-0 place-items-center rounded-full" style={{ background: G.surfaceInset }}>
            <Icon name={hen ? "calendar" : "video"} size={20} color={G.accent} />
          </span>
          <div className="min-w-0 flex-1">
            {hen ? (
              <>
                <p className={`${s.motDong} text-[16px] font-semibold leading-[22px] tracking-[-0.3px] text-white`}>{hen.khi}</p>
                <p className={`${s.haiDong} mt-[2px] text-[14px] leading-[19px]`} style={{ color: G.textMuted }}>
                  {hen.phu}
                </p>
              </>
            ) : (
              <p className="text-[14px] leading-[19px]" style={{ color: G.textMuted }}>
                Gọi video 20 phút với chuyên viên ngay trong ứng dụng. Bạn chọn một giờ trống trong tuần.
              </p>
            )}
          </div>
          <span className={`${s.noi} shrink-0 rounded-full px-[16px] py-[10px] text-[14px] font-semibold leading-[19px] text-white`} style={{ backgroundColor: G.surfaceAction }}>
            {hen ? "Gọi video" : "Đặt lịch mới"}
          </span>
        </Reveal>
        {baoApp && (
          <p className="mt-[10px] text-[12px] font-medium leading-[17px]" style={{ color: G.textFaint }}>
            Đặt lịch và gọi video với chuyên viên đang chỉ có trong app TheraHOME.
          </p>
        )}
      </div>
    </div>
  );
}
