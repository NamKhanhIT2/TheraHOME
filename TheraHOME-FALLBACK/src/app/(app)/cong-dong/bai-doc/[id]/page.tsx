import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { Icon } from "@/components/Icon";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { BAI_DOC } from "@/components/cong-dong/bai-doc";
import { MAU } from "@/components/cong-dong/chung";

export const metadata: Metadata = { title: "Bài viết · TheraHOME" };

/* Bài đọc chính thức. Dịch từ TheraHOME-APP/app/community/article/[articleId].tsx:
 * thẻ đầu (logo tím, "TheraHOME · tag", tiêu đề display, tóm tắt, số phút
 * đọc) rồi thẻ thân bài + dòng hỗ trợ. (09/12/2026) */
export default async function TrangBaiDoc({ params }: { params: Promise<{ id: string }> }) {
  await batBuocDangNhap();
  const { id } = await params;
  const a = BAI_DOC.find((x) => x.id === id);
  return (
    <div className="troi-cong-dong min-h-dvh pt-[env(safe-area-inset-top)]">
      <div className="mx-auto max-w-[34rem]">
        <ThanhQuayLai ve="/cong-dong/nguoi/official" tieuDe="Bài viết" />
        <main className="px-5" style={{ paddingBottom: "calc(var(--nav-cao) + 40px)" }}>
          {!a ? (
            <p className="mt-20 text-center text-[16px]" style={{ color: MAU.chuNhat }}>Chưa có nội dung.</p>
          ) : (
            <>
              <div className="mt-2 flex flex-col gap-[10px] rounded-[20px] p-5" style={{ background: MAU.noi }}>
                <span className="grid size-11 place-items-center rounded-[14px]" style={{ background: MAU.timDam }}>
                  <Icon name="heart" size={22} color="#fff" />
                </span>
                <span className="text-[14px] leading-[19px]" style={{ color: MAU.tim }}>TheraHOME · {a.tag}</span>
                <h1 className="text-[28px] leading-[35px] font-bold">{a.tieuDe}</h1>
                <p className="text-[16px] leading-[22px]" style={{ color: MAU.chuMo }}>{a.tomTat}</p>
                <span className="text-[14px] leading-[19px]" style={{ color: MAU.chuNhat }}>{a.phutDoc} phút đọc</span>
              </div>
              <article className="mt-4 rounded-[20px] p-5" style={{ background: MAU.mat }}>
                {a.than.map((d, i) => (
                  <p key={i} className="mb-4 text-[16px] leading-[25px]">{d}</p>
                ))}
                <div className="flex items-center gap-[10px] border-t pt-4" style={{ borderColor: MAU.vien }}>
                  <Icon name="message-circle" size={18} color={MAU.timDam} />
                  <span className="flex-1 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>Bạn cần hỗ trợ? Hãy mở nút chat để trao đổi với TheraHOME.</span>
                </div>
              </article>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
