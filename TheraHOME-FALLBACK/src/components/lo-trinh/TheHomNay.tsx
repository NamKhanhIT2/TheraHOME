"use client";

import { Icon } from "@/components/Icon";
import type { NgayLT } from "./LoTrinh";

/* Buổi hôm nay, tách khỏi lịch thành một thẻ riêng. Dịch từ
 * TheraHOME-APP/src/components/roadmap/TodayCard.tsx. Ngày đã xong vẫn mở
 * lại được — đổi chữ, không đổi việc nút làm. (09/12/2026) */

const MUTED = "rgba(255,255,255,0.65)";
const TICK = "#2F8FFF";
const FOCUS = "#E5484D";

/** Mỗi buổi đều 10 phút; danh mục không có cột thời lượng (SESSION_MINUTES). */
const SO_PHUT = 10;

export function TheHomNay({ n, dongNgay, onBatDau }: { n: NgayLT; dongNgay: string; onBatDau: () => void }) {
  // "Giai đoạn 1 · Giảm khó chịu & làm quen": chip là tên giai đoạn, tiêu đề
  // mang mục đích của giai đoạn.
  const [nhanGd, ...conLai] = n.tenGd.split("·").map((x) => x.trim());
  const chuDe = conLai.join(" · ");
  const xong = n.trangThai === "done";

  return (
    <div className="mt-[14px] rounded-[22px] border p-[16px]" style={{ background: "rgba(20,40,56,0.38)", borderColor: "rgba(255,255,255,0.12)" }}>
      <div className="flex items-center gap-[8px]">
        <span className="size-[9px] rounded-full" style={{ background: xong ? TICK : FOCUS }} />
        <span className="text-[12px] font-medium uppercase leading-[17px] tracking-[0.8px]" style={{ color: MUTED }}>
          {dongNgay}
        </span>
      </div>

      <h2 className="mt-[8px] text-[20px] font-bold leading-[26px] tracking-[-0.3px] text-white">
        Ngày {n.soNgay}
        {chuDe ? ` · ${chuDe}` : ""}
      </h2>

      <div className="mt-[10px] flex flex-wrap gap-[8px]">
        {nhanGd ? (
          <span
            className="max-w-[60%] truncate rounded-full px-[12px] py-[7px] text-[12px] font-medium leading-[17px]"
            style={{ background: "rgba(255,255,255,0.07)", color: MUTED, boxShadow: "0 3px 8px rgba(0,0,0,0.45)" }}
          >
            {nhanGd}
          </span>
        ) : null}
        <span className="flex items-center gap-[6px] py-[7px]">
          <Icon name="clock" size={13} color={MUTED} />
          <span className="text-[12px] font-medium leading-[17px]" style={{ color: MUTED }}>
            {SO_PHUT} phút
          </span>
        </span>
      </div>

      {xong ? (
        <div className="mt-[12px] flex items-center gap-[6px]">
          <Icon name="check" size={15} color={TICK} strokeWidth={2.6} />
          <span className="text-[12px] font-medium leading-[17px]" style={{ color: TICK }}>
            Đã hoàn thành
          </span>
        </div>
      ) : null}

      <button
        type="button"
        onClick={onBatDau}
        className="mt-[16px] flex min-h-[54px] w-full items-center justify-center gap-[10px] rounded-[16px] active:opacity-85"
        style={xong ? { background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" } : { background: FOCUS }}
      >
        <Icon name="play" size={16} color="#fff" strokeWidth={2.4} />
        <span className="text-[16px] font-bold leading-[21px] text-white">{xong ? "Xem lại buổi hôm nay" : "Bắt đầu buổi chăm sóc"}</span>
      </button>
    </div>
  );
}
