import { G } from "@/components/home/mau";
import hs from "@/components/home/home.module.css";

import { OKichHoat } from "@/components/OKichHoat";

/* Khách chưa có lộ trình: app chặn ở màn kích hoạt (nhập số điện thoại /
 * email đặt hàng). Web làm được luôn từ 10/12/2026 — xem kichHoat trong
 * src/app/hanh-dong.ts. Vẫn trên đúng nền trời của Home. */

export function KichHoatTrongApp({ productId, tenMay, loiTruoc }: { productId: string | null; tenMay: string; loiTruoc: string | null }) {
  return (
    <main className={`${hs.hero} troi-home fixed inset-0 flex flex-col items-center justify-center px-[28px]`} style={{ paddingBottom: "calc(var(--nav-cao) + 24px)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/home/brandmark-blue.webp" alt="" width={52} height={52} className="size-[52px] rounded-[16px]" />
      <h1 className="mt-[14px] max-w-[22rem] text-center text-[22px] font-bold leading-[28px] text-white">Kích hoạt {tenMay}</h1>
      <p className="mt-[6px] max-w-[22rem] text-center text-[14px] leading-[20px]" style={{ color: G.textSoft }}>
        Nhập số điện thoại hoặc email bạn đã dùng khi đặt hàng để mở lộ trình tập.
      </p>
      <div className="w-full max-w-[20rem]">{productId ? <OKichHoat productId={productId} loiTruoc={loiTruoc} /> : null}</div>
    </main>
  );
}
