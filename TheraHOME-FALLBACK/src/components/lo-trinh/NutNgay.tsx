"use client";

import { Icon } from "@/components/Icon";
import s from "./lo-trinh.module.css";
import type { NgayLT } from "./LoTrinh";

/* Một ngày trong danh sách. Dịch từ TheraHOME-APP/src/components/PathNode.tsx.
 * Hàng "hôm nay" chỉ có một lớp nền 6% và viền mảnh đỏ — không vòng đỏ,
 * không phát sáng (quy tắc 29). (09/12/2026) */

const TRON = 44;
const TEXT = "#FFFFFF";
const MUTED = "rgba(255,255,255,0.65)";
const FAINT = "rgba(255,255,255,0.55)";
const HAIR = "rgba(255,255,255,0.12)";
const FOCUS = "#E5484D";
const TICK = "#2F8FFF";
const MISSED = "#FF5A5F";
const KNOB_ICON = "#6F7C8B";

function Noi({ xong }: { xong: boolean }) {
  // Từ đáy nút này tới đỉnh nút kế: vẽ từ tâm thì đường xuyên qua nút trong.
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute w-[3px] rounded-[1.5px]"
      style={{ left: 10 + TRON / 2 - 1.5, top: TRON + 9, bottom: -9 }}
    >
      {xong ? (
        <span className="absolute inset-0" style={{ background: TICK }} />
      ) : (
        <span className="flex h-full flex-col items-center justify-evenly">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="h-[3px] w-[2px] rounded-[1px]" style={{ background: HAIR }} />
          ))}
        </span>
      )}
    </span>
  );
}

export function NutNgay({
  n,
  laHomNay,
  khongGioiHan,
  choMua,
  laCuoi,
  onBam,
}: {
  n: NgayLT;
  laHomNay: boolean;
  khongGioiHan: boolean;
  choMua: boolean;
  laCuoi: boolean;
  onBam: () => void;
}) {
  const xong = n.trangThai === "done";
  const hienTai = n.trangThai === "current";
  const lo = n.trangThai === "missed";
  const sapToi = n.trangThai === "upcoming";
  const khoa = n.trangThai === "locked";
  const moThem = khongGioiHan && (khoa || sapToi);
  const dong = (khoa || sapToi) && !moThem;
  const song = (laHomNay && !xong) || (hienTai && !xong);

  const trangThai = laHomNay
    ? "Hôm nay"
    : xong
      ? "Đã hoàn thành"
      : lo
        ? "Chưa hoàn thành"
        : khongGioiHan
          ? "Sẵn sàng để xem"
          : choMua
            ? "Có thể xem sau 2 ngày nữa"
            : sapToi
              ? "Mở khoá vào 0h"
              : "Chưa mở khóa";

  if (n.nghi) {
    return (
      <div className="relative flex items-center gap-[14px] px-[10px] py-[9px]">
        {!laCuoi ? <Noi xong={xong} /> : null}
        <span className={s.num} style={{ width: TRON, height: TRON }}>
          <Icon name="moon" size={16} color={FAINT} />
        </span>
        <span className="flex flex-1 flex-col gap-[1px]">
          <span className="text-[17.5px] font-semibold leading-[23px] tracking-[-0.2px]" style={{ color: MUTED }}>
            Ngày {n.soNgay}
          </span>
          <span className="text-[14.5px] leading-[20px]" style={{ color: FAINT }}>
            Ngày nghỉ · cách ly
          </span>
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onBam}
      className={`relative flex w-full items-center gap-[14px] px-[10px] py-[9px] text-left ${dong ? "cursor-default" : "active:opacity-65"}`}
    >
      {!laCuoi ? <Noi xong={xong} /> : null}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[18px] border"
        style={song ? { background: "rgba(229,72,77,0.06)", borderColor: "rgba(229,72,77,0.34)" } : { borderColor: "transparent" }}
      />
      <span className={s.num} style={{ width: TRON, height: TRON, opacity: dong ? 0.75 : 1 }}>
        {xong ? (
          <span className={s.bat}>
            <Icon name="check" size={20} color={TICK} strokeWidth={3} />
          </span>
        ) : (
          <span className="text-[15px] font-semibold leading-[20px]" style={{ color: song ? TEXT : FAINT }}>
            {n.soNgay}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[1px]">
        <span className="text-[17.5px] font-semibold leading-[23px] tracking-[-0.2px]" style={{ color: dong ? MUTED : TEXT }}>
          Ngày {n.soNgay}
        </span>
        <span className="truncate text-[14.5px] leading-[20px]" style={{ color: song ? FOCUS : lo ? MISSED : FAINT }}>
          {trangThai}
        </span>
      </span>
      <span className={s.num} style={{ width: 38, height: 38 }}>
        <Icon name={song ? "play" : dong ? "lock" : "chevron-right"} size={16} color={song ? FOCUS : KNOB_ICON} strokeWidth={2.2} />
      </span>
    </button>
  );
}
