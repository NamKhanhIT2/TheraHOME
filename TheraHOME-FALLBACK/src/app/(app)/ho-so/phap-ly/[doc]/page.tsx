import type { Metadata } from "next";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { KINH, KhungHoSo } from "@/components/ho-so/chung";
import { PHAP_LY, type KhoaPhapLy } from "@/components/ho-so/phap-ly";

/* Văn bản pháp lý. Dịch từ TheraHOME-APP/app/profile/legal/[doc].tsx +
 * src/components/LegalDocBody.tsx: dòng 0 tiêu đề lớn, dòng 1 phụ đề đậm,
 * dòng 2 chữ nhỏ mờ, dòng 3 hộp lưu ý (trừ khi là tiêu đề mục), "1. " là
 * mục, "2.1 " là mục con, dòng bắt đầu bằng tab hoặc "•" là gạch đầu dòng.
 * Khoá lạ → terms, như app. (09/12/2026) */

const TIEU_DE_MUC = /^(\d+)\.(?:(\d+)\s|\s)/;

function khoa(v: string): KhoaPhapLy {
  return v === "privacy" || v === "security" || v === "community" ? v : "terms";
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }): Promise<Metadata> {
  return { title: `${PHAP_LY[khoa((await params).doc)].tieuDe} · TheraHOME` };
}

export default async function TrangPhapLy({ params }: { params: Promise<{ doc: string }> }) {
  const vb = PHAP_LY[khoa((await params).doc)];
  const dong = vb.chu.split("\n");
  return (
    <KhungHoSo>
      <ThanhQuayLai ve="/ho-so/tai-khoan" tieuDe={vb.tieuDe} />
      <main className="px-5 pt-1">
        {dong.map((tho, i) => {
          const l = tho.trim();
          if (!l) return null;
          const muc = TIEU_DE_MUC.exec(l);
          if (i === 0) return <h1 key={i} className="mb-1 text-[28px] leading-[34px] font-bold">{l}</h1>;
          if (i === 1) return <p key={i} className="mb-0.5 text-[14px] font-semibold" style={{ color: KINH.chuMo }}>{l}</p>;
          if (i === 2) return <p key={i} className="mb-[14px] text-[12px]" style={{ color: KINH.chuNhat }}>{l}</p>;
          if (i === 3 && !muc)
            return (
              <div key={i} className="mb-[18px] rounded-[14px] p-3" style={{ background: "rgba(255,255,255,0.06)" }}>
                <p className="text-[12px] leading-[19px]" style={{ color: KINH.chuMo }}>{l}</p>
              </div>
            );
          if (muc)
            return muc[2] ? (
              <h3 key={i} className="mt-[14px] mb-1 text-[13.5px] font-bold">{l}</h3>
            ) : (
              <h2 key={i} className="mt-5 mb-1.5 text-[15px] font-bold">{l}</h2>
            );
          if (tho.startsWith("\t") || l.startsWith("•"))
            return (
              <div key={i} className="mb-1.5 flex gap-1 pl-1 text-[13.5px] leading-5" style={{ color: KINH.chuMo }}>
                <span>•</span>
                <span className="flex-1">{l.replace(/^•\s*/, "")}</span>
              </div>
            );
          return <p key={i} className="mb-2 text-[13.5px] leading-[21px]" style={{ color: KINH.chuMo }}>{l}</p>;
        })}
      </main>
    </KhungHoSo>
  );
}
