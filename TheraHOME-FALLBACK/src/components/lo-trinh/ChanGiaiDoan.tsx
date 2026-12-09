import { Icon } from "@/components/Icon";
import s from "./lo-trinh.module.css";

/* Hàng khảo sát cuối mỗi giai đoạn. Dịch từ
 * TheraHOME-APP/src/components/roadmap/PhaseFooter.tsx: cùng khung với một
 * hàng ngày. Chưa tới ngày cuối → khoá kèm "Hoàn thành Ngày N để mở khoá";
 * tới rồi → hàng sáng viền xanh; làm rồi → dấu tick.
 *
 * Màn khảo sát (/quiz) chỉ có trong app, nên hai trạng thái "làm được" ở đây
 * không bấm đi đâu mà ghi "Có trong app" thay cho mũi tên. (09/12/2026) */

const MUTED = "rgba(255,255,255,0.65)";
const FAINT = "rgba(255,255,255,0.55)";
const KNOB_ICON = "#6F7C8B";

export function ChanGiaiDoan({
  moKhaoSat,
  coKhaoSat,
  daKhaoSat,
  ngayCuoi,
  gap,
}: {
  moKhaoSat: boolean;
  coKhaoSat: boolean;
  daKhaoSat: boolean;
  ngayCuoi: number;
  gap: boolean;
}) {
  if (!coKhaoSat || gap) return null;

  const tieuDe = (mau: string) => (
    <span className="text-[17.5px] font-semibold leading-[23px] tracking-[-0.2px]" style={{ color: mau }}>
      Khảo sát &amp; đánh giá giai đoạn
    </span>
  );
  const coTrongApp = (
    <span className="text-[14px] leading-[19px]" style={{ color: FAINT }}>
      Có trong app
    </span>
  );

  if (!moKhaoSat) {
    return (
      <div className="flex items-center gap-[14px] px-[10px] py-[9px]">
        <span className={s.num} style={{ width: 44, height: 44 }}>
          <Icon name="lock" size={17} color={FAINT} />
        </span>
        <span className="flex flex-1 flex-col gap-[1px]">
          {tieuDe(MUTED)}
          <span className="text-[14px] leading-[19px]" style={{ color: FAINT }}>
            Hoàn thành Ngày {ngayCuoi} để mở khoá
          </span>
        </span>
        <span className={s.num} style={{ width: 38, height: 38 }}>
          <Icon name="lock" size={16} color={KNOB_ICON} strokeWidth={2.2} />
        </span>
      </div>
    );
  }

  if (!daKhaoSat) {
    return (
      <div
        className="flex items-center gap-[14px] rounded-[18px] border px-[10px] py-[9px]"
        style={{ background: "rgba(255,255,255,0.06)", borderColor: "rgba(95,184,245,0.38)" }}
      >
        <span className={s.num} style={{ width: 44, height: 44 }}>
          <Icon name="clipboard-check" size={18} color="#5FB8F5" />
        </span>
        <span className="flex flex-1 flex-col gap-[1px]">
          {tieuDe("#FFFFFF")}
          {coTrongApp}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-[14px] px-[10px] py-[9px]">
      <span className={s.num} style={{ width: 44, height: 44 }}>
        <Icon name="check" size={19} color="#2F8FFF" strokeWidth={2.6} />
      </span>
      <span className="flex flex-1 flex-col gap-[1px]">
        {tieuDe("#FFFFFF")}
        {coTrongApp}
      </span>
    </div>
  );
}
