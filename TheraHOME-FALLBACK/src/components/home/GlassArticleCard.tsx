import Link from "next/link";
import { Reveal } from "./Reveal";
import { G } from "./mau";
import s from "./home.module.css";

/* Mục "Gợi ý cho bạn": một bài chính thức của TheraHOME. Dịch từ
 * TheraHOME-APP/src/components/home/GlassArticleCard.tsx và phần
 * sectionHeader của app/(tabs)/home.tsx. (09/12/2026) */
export function GlassArticleSection({
  bai,
}: {
  bai: { id: string; tieuDe: string; moTa: string; anh: string | null; luc: string } | null;
}) {
  return (
    <div>
      <Reveal className="mb-[2px] flex items-center justify-between px-[8px] pt-[4px]">
        <h2 className="text-[18px] font-semibold leading-[24px] tracking-[-0.3px] text-white">Gợi ý cho bạn</h2>
        <Link href="/cong-dong" className="text-[14px] font-semibold leading-[19px]" style={{ color: G.link }}>
          Xem tất cả
        </Link>
      </Reveal>
      {bai ? (
        <Link href={`/cong-dong/${bai.id}`} aria-label={bai.tieuDe} className={`${s.bamMo} block px-[8px] transition-opacity`}>
          <Reveal className="flex gap-[12px]">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-[5px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/home/brandmark-blue.webp" alt="" width={22} height={22} className="size-[22px] rounded-[7px] object-contain" />
                <span className="text-[14px] font-bold leading-[19px] text-white">TheraHOME</span>
                <span className="grid size-[15px] place-items-center rounded-full text-[9px] font-bold leading-[12px] text-white" style={{ background: G.accentStrong }}>
                  ✓
                </span>
                <span className="text-[12px] font-medium leading-[17px]" style={{ color: G.textFaint }}>
                  {" "}
                  · {bai.luc}
                </span>
              </div>
              <p className={`${s.haiDong} mt-[10px] text-[16px] font-semibold leading-[22px] tracking-[-0.3px] text-white`}>{bai.tieuDe}</p>
              <p className={`${s.haiDong} mt-[4px] text-[14px] leading-[19px]`} style={{ color: G.textMuted }}>
                {bai.moTa}
              </p>
              <p className="mt-[8px] text-[14px] font-semibold leading-[19px]" style={{ color: G.accent }}>
                Đọc thêm →
              </p>
            </div>
            {bai.anh && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bai.anh}
                alt=""
                loading="lazy"
                className="size-[92px] shrink-0 rounded-[14px] object-cover"
                style={{ background: G.surfaceInset }}
              />
            )}
          </Reveal>
        </Link>
      ) : (
        <Reveal>
          <p className="py-[8px] text-[14px] leading-[19px]" style={{ color: G.textFaint }}>
            Chưa có gợi ý nào từ TheraHOME.
          </p>
        </Reveal>
      )}
    </div>
  );
}
