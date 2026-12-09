import { G } from "@/components/home/mau";
import hs from "@/components/home/home.module.css";

/* Khách chưa kích hoạt máy: app chặn ở màn kích hoạt (nhập số điện thoại /
 * email đặt hàng, gửi mã). Web không làm luồng đó — chỉ một màn ngắn mời mở
 * app, trên đúng nền trời của Home. (09/12/2026) */

const APP_STORE = "https://apps.apple.com/vn/app/therahome/id6803739232";
const PLAY = "https://play.google.com/store/apps/details?id=ai.therahome";

export function KichHoatTrongApp() {
  return (
    <main className={`${hs.hero} troi-home fixed inset-0 flex flex-col items-center justify-center px-[28px]`} style={{ paddingBottom: "calc(var(--nav-cao) + 24px)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/home/brandmark-blue.webp" alt="" width={52} height={52} className="size-[52px] rounded-[16px]" />
      <h1 className="mt-[14px] max-w-[22rem] text-center text-[22px] font-bold leading-[28px] text-white">Kích hoạt máy trong app TheraHOME</h1>
      <p className="mt-[6px] max-w-[22rem] text-center text-[14px] leading-[20px]" style={{ color: G.textSoft }}>
        Mở app trên điện thoại, nhập số điện thoại hoặc email đã dùng khi đặt hàng để mở lộ trình. Xong rồi quay lại đây là thấy lộ trình của bạn.
      </p>
      <div className="mt-[22px] flex w-full max-w-[20rem] flex-col gap-[10px]">
        <a href={APP_STORE} target="_blank" rel="noopener noreferrer" className={`${hs.nutNeu} ${hs.bam} rounded-full px-[24px] py-[13px] text-center text-[16px] font-semibold leading-[23px] text-white`}>
          Tải trên App Store
        </a>
        <a href={PLAY} target="_blank" rel="noopener noreferrer" className={`${hs.nutNeu} ${hs.bam} rounded-full px-[24px] py-[13px] text-center text-[16px] font-semibold leading-[23px] text-white`}>
          Tải trên Google Play
        </a>
      </div>
    </main>
  );
}
