"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { AnhTacGia } from "./AnhDaiDien";
import { ChuMoRong } from "./ChuMoRong";
import { DauXacMinh } from "./DanhSachBai";
import { LuoiAnh } from "./LuoiAnh";
import { TheTienDo } from "./TheTienDo";
import { ThanhQuayLai } from "./ThanhQuayLai";
import { BAI_DOC } from "./bai-doc";
import { MAU, thoiGianTruoc, type Bai } from "./chung";

/* Phần client của hồ sơ cộng đồng (app/community/profile/[userId].tsx):
 * thẻ hồ sơ, hàng tab viên, và nội dung từng tab. (09/12/2026) */

type Tab = "posts" | "saved" | "achievements" | "journey";

export function HoSoCongDong({
  chinhThuc,
  cuaToi,
  nguoi,
  bai,
  daLuu,
  chuongTrinh,
}: {
  chinhThuc: boolean;
  cuaToi: boolean;
  nguoi: { id: string; ten: string; anh: string | null; chuoi: number; loTrinhXong: number; soBai: number } | null;
  bai: Bai[];
  daLuu: Bai[];
  chuongTrinh: { id: string; ten: string; ngay: number; tong: number; chuoi: number; tuanThu: number }[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("posts");
  const ten = chinhThuc ? "TheraHOME" : nguoi!.ten;
  const tabs: [Tab, string][] = chinhThuc
    ? [["posts", "Bài viết"], ["journey", "Kiến thức"]]
    : cuaToi
      ? [["posts", "Bài viết"], ["saved", "Đã lưu"], ["achievements", "Thành tích"], ["journey", "Hành trình"]]
      : [["posts", "Bài viết"], ["journey", "Hành trình"]];
  const hanhTrinh = bai.filter((b) => b.anhChup || b.ngayMoc != null || b.giaiDoanMoc);
  const ds = tab === "saved" ? daLuu : tab === "journey" ? hanhTrinh : bai;
  const thanhTich = [
    { id: "day-7", icon: "🔥", ten: "7 ngày liên tục", chiTiet: "Duy trì thói quen trong 7 ngày", dat: chuongTrinh.some((c) => c.chuoi >= 7) },
    { id: "day-14", icon: "⚡", ten: "14 ngày liên tục", chiTiet: "Kiên trì thêm một chặng dài", dat: chuongTrinh.some((c) => c.chuoi >= 14) },
    { id: "first-program", icon: "🏆", ten: "Lộ trình đầu tiên", chiTiet: "Hoàn thành trọn vẹn một lộ trình", dat: chuongTrinh.some((c) => c.tuanThu >= 100) },
  ];

  return (
    <div className="troi-cong-dong min-h-dvh pt-[env(safe-area-inset-top)]">
      <div className="mx-auto max-w-[34rem]">
        <ThanhQuayLai ve="/cong-dong" tieuDe={chinhThuc ? "TheraHOME" : cuaToi ? "Hồ sơ của tôi" : "Hồ sơ cộng đồng"} />
        <main className="p-5" style={{ paddingBottom: "calc(var(--nav-cao) + 44px)" }}>
          <div
            className="flex flex-col items-center rounded-[22px] border p-[22px]"
            style={{ background: chinhThuc ? MAU.noi : MAU.mat, borderColor: chinhThuc ? MAU.timDam : MAU.vien }}
          >
            <AnhTacGia ten={ten} id={chinhThuc ? null : nguoi!.id} anh={chinhThuc ? null : nguoi!.anh} co={76} chinhThuc={chinhThuc} />
            <div className="mt-3 flex items-center gap-[7px]">
              <h2 className="text-[18px] leading-[24px] font-semibold">{ten}</h2>
              {chinhThuc ? <DauXacMinh /> : null}
            </div>
            {chinhThuc ? (
              <p className="mt-2 text-center text-[14px] leading-[20px]" style={{ color: MAU.chuMo }}>
                Kiến thức, thử thách, video và thông báo chính thức từ TheraHOME.
              </p>
            ) : (
              <div className="mt-[18px] flex w-full">
                {[
                  [`🔥 ${nguoi!.chuoi}`, "ngày liên tục"],
                  [`✓ ${nguoi!.loTrinhXong}`, "lộ trình xong"],
                  [`📝 ${nguoi!.soBai}`, "bài chia sẻ"],
                ].map(([gt, nhan], i) => (
                  <div key={nhan} className={`flex flex-1 flex-col items-center gap-0.5 ${i ? "border-l" : ""}`} style={{ borderColor: MAU.vien }}>
                    <span className="text-[15px] font-extrabold">{gt}</span>
                    <span className="text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>{nhan}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="-mr-5 flex gap-2 overflow-x-auto py-[18px] pr-5 [scrollbar-width:none]">
            {tabs.map(([k, nhan]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className="shrink-0 rounded-full border px-[14px] py-[9px] text-[14px] leading-[19px] font-semibold"
                style={{ borderColor: tab === k ? MAU.timDam : MAU.vien, background: tab === k ? MAU.noi : MAU.mat, color: tab === k ? MAU.timDam : MAU.chuMo }}
              >
                {nhan}
              </button>
            ))}
          </div>

          {tab === "achievements" && cuaToi ? (
            <div className="flex flex-col gap-[10px]">
              {thanhTich.map((a) => (
                <div key={a.id} className="flex min-h-[76px] items-center gap-[11px] rounded-[16px] border p-[14px]" style={{ background: MAU.noi, borderColor: a.dat ? MAU.timDam : MAU.vien }}>
                  <span className="text-[27px]" style={{ opacity: a.dat ? 1 : 0.45 }}>{a.icon}</span>
                  <div className="flex-1">
                    <div className="text-[14px] leading-[19px] font-bold">{a.ten}</div>
                    <div className="mt-0.5 text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>{a.dat ? "Đã đạt" : a.chiTiet}</div>
                  </div>
                  {a.dat ? <Icon name="check" size={17} color={MAU.timDam} /> : <Icon name="lock" size={16} color={MAU.chuNhat} />}
                </div>
              ))}
            </div>
          ) : chinhThuc && tab === "journey" ? (
            <div className="flex flex-col gap-[10px]">
              {BAI_DOC.map((a) => (
                <Link key={a.id} href={`/cong-dong/bai-doc/${a.id}`} className="block rounded-[16px] p-[15px]" style={{ background: MAU.mat }}>
                  <div className="text-[12px] leading-[17px] font-medium" style={{ color: MAU.timDam }}>{a.tag}</div>
                  <div className="mt-1 text-[16px] leading-[23px] font-semibold">{a.tieuDe}</div>
                  <div className="mt-1 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>{a.tomTat}</div>
                  <div className="mt-2 text-[12px] leading-[17px] font-medium" style={{ color: MAU.timDam }}>Đọc thêm →</div>
                </Link>
              ))}
            </div>
          ) : tab === "journey" && cuaToi ? (
            <div className="flex flex-col gap-[10px]">
              {chuongTrinh.map((c) => (
                <Link key={c.id} href="/lo-trinh" className="flex items-center gap-[11px] rounded-[16px] border p-[14px]" style={{ background: MAU.mat, borderColor: MAU.vien }}>
                  <span className="grid size-[38px] place-items-center rounded-[12px]" style={{ background: MAU.noi }}>
                    <Icon name="dumbbell" size={18} color={MAU.timDam} />
                  </span>
                  <div className="flex-1">
                    <div className="text-[16px] leading-[23px] font-semibold">{c.ten}</div>
                    <div className="mt-0.5 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>
                      Ngày {c.ngay}/{c.tong} · 🔥 {c.chuoi} ngày
                    </div>
                    <div className="mt-[9px] h-[5px] overflow-hidden rounded-[3px]" style={{ background: MAU.noi }}>
                      <div className="h-full rounded-[3px]" style={{ width: `${Math.min(100, c.tuanThu)}%`, background: MAU.timDam }} />
                    </div>
                  </div>
                  <Icon name="chevron-right" size={18} color={MAU.chuNhat} />
                </Link>
              ))}
              {chuongTrinh.length === 0 ? <Rong nhan="Bạn chưa có hành trình nào." /> : null}
            </div>
          ) : (
            <div className="flex flex-col gap-[10px]">
              {ds.map((b) => (
                <div key={b.id} role="link" tabIndex={0} onClick={() => router.push(`/cong-dong/${b.id}`)} className="cursor-pointer rounded-[16px] p-[15px]" style={{ background: MAU.mat }}>
                  <div className="flex items-center gap-[9px]">
                    <AnhTacGia ten={b.tenTacGia} id={b.tacGiaId} anh={b.anhTacGia} co={34} chinhThuc={b.chinhThuc} />
                    <div className="flex-1">
                      <div className="flex items-center gap-[5px]">
                        <span className="text-[14px] leading-[19px] font-bold">{b.tenTacGia}</span>
                        {b.chinhThuc ? <DauXacMinh /> : null}
                      </div>
                      <div className="text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>{thoiGianTruoc(b.taoLuc)}</div>
                    </div>
                  </div>
                  <div className="mt-[10px]">
                    <ChuMoRong text={b.noiDung} className="text-[16px] leading-[23px]" />
                  </div>
                  <LuoiAnh media={b.media} feed={b.mediaFeed} poster={b.poster} />
                  {b.anhChup ? <TheTienDo loai={b.loai} s={b.anhChup} /> : null}
                  <div className="mt-2 text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>
                    {b.soThich} cảm xúc · {b.soBinhLuan} bình luận
                  </div>
                </div>
              ))}
              {ds.length === 0 ? <Rong nhan={tab === "saved" ? "Bạn chưa lưu bài viết nào." : "Chưa có nội dung."} /> : null}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function Rong({ nhan }: { nhan: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[16px] p-6" style={{ background: MAU.noi }}>
      <Icon name="bookmark" size={22} color={MAU.chuNhat} />
      <span className="text-[14px] leading-[19px]" style={{ color: MAU.chuNhat }}>{nhan}</span>
    </div>
  );
}
