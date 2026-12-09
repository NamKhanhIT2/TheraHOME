import { Icon } from "@/components/Icon";
import type { AnhChup } from "./chung";

/** = ProgressShareCard (TheraHOME-APP/src/components/ProgressShareCard.tsx).
 * App vẽ thẻ này bằng màu của theme SÁNG (primaryTint05 nền, primary viền)
 * ngay cả trên bảng tin tối — giữ y vậy cho giống. (09/12/2026) */
export function TheTienDo({ loai, s }: { loai: string; s: AnhChup }) {
  const coDau = s.painBefore != null && s.painAfter != null;
  return (
    <div className="mt-[10px] rounded-[14px] border-[1.5px] p-[14px]" style={{ background: "#F2F8FD", borderColor: "#007FD9" }}>
      <div className="text-[16px] leading-[23px] font-semibold" style={{ color: "#0066AD" }}>
        {loai === "exercise" ? s.productName : `${s.dayNumber} ngày cùng TheraHOME`}
      </div>
      {loai === "exercise" ? (
        <div className="mt-[2px] text-[14px] leading-[19px]" style={{ color: "#6B7480" }}>
          Ngày {s.dayNumber}/{s.totalDays}
        </div>
      ) : null}
      <div className="mt-[10px] flex flex-col gap-[6px] text-[14px] leading-[19px]" style={{ color: "#16213A" }}>
        {coDau ? (
          <div className="flex items-center gap-2">
            <Icon name="activity" size={14} color="#007FD9" />
            Mức khó chịu: {s.painBefore}/10 → {s.painAfter}/10
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <Icon name="check" size={14} color="#007FD9" />
          Đã hoàn thành: {s.daysCompleted}/{s.dayNumber} ngày
        </div>
        {s.streak > 0 ? (
          <div className="flex items-center gap-2">
            <span className="text-[14px]">🔥</span>
            Chuỗi hiện tại: {s.streak} ngày
          </div>
        ) : null}
      </div>
    </div>
  );
}
