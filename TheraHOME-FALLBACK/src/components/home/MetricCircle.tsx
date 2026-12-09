import { Icon } from "@/components/Icon";
import { G } from "./mau";
import s from "./home.module.css";

/* Một trong bốn chỉ số trên đầu hero. Dịch từ
 * TheraHOME-APP/src/components/home/MetricCircle.tsx: đĩa 64px kính nổi,
 * icon 13, số 19/22, nhãn captionSm. (09/12/2026) */
export function MetricCircle({ icon, value, label, onClick }: { icon: string; value: string; label: string; onClick?: () => void }) {
  const noiDung = (
    <>
      <span className={`${s.noi} ${s.coBong} flex size-[64px] flex-col items-center justify-center gap-[2px] rounded-full`}>
        <Icon name={icon} size={13} color={G.textSoft} />
        <span className={`${s.so} ${s.motDong} max-w-[58px] text-[19px] leading-[22px] tracking-[-0.4px] text-white`}>{value}</span>
      </span>
      <span className={`${s.motDong} max-w-[72px] text-[12px] font-medium leading-[17px]`} style={{ color: G.textSoft }}>
        {label}
      </span>
    </>
  );
  const lop = "flex w-[72px] flex-col items-center gap-[8px]";
  if (!onClick) {
    return (
      <div className={lop} aria-label={`${label}: ${value}`}>
        {noiDung}
      </div>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-label={`${label}: ${value}`} className={`${lop} transition-opacity active:opacity-70`}>
      {noiDung}
    </button>
  );
}
