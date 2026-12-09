"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { suaHoSo } from "@/app/hanh-dong";
import { AnhHoSo } from "@/components/cong-dong/AnhDaiDien";
import { BaoTin } from "@/components/cong-dong/HopThoai";
import { KINH, NutTrongApp } from "./chung";

/** Form của app/profile/edit.tsx: ảnh 84 (đổi ảnh cần tải lên Storage →
 * "Có trong app"), Tên, Số điện thoại, hai hàng chip, nút "Lưu thay đổi"
 * (Button tone glass: nền tick, bo 14, cao 15+20+15). (09/12/2026) */
export function SuaHoSo(p: { anh: string | null; ten: string; sdt: string; vung: string; mucTieu: string; dsVung: string[]; dsMucTieu: string[] }) {
  const router = useRouter();
  const [ten, setTen] = useState(p.ten);
  const [sdt, setSdt] = useState(p.sdt);
  const [vung, setVung] = useState(p.vung);
  const [mucTieu, setMucTieu] = useState(p.mucTieu);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState(false);

  async function luu() {
    if (dang) return;
    setDang(true);
    const kq = await suaHoSo({ full_name: ten.trim() || null, phone: sdt.trim() || null, treatment_area: vung || null, goal: mucTieu || null }).catch(() => ({ loi: "x" }));
    setDang(false);
    if (kq.loi) setLoi(true);
    else if (window.history.length > 1) router.back();
    else router.push("/ho-so");
  }

  const o = "w-full rounded-[14px] border p-[13px] text-[15px] outline-none focus:border-[rgba(255,255,255,0.3)]";
  return (
    <main className="px-5 pt-1">
      <div className="my-5 flex justify-center">
        <NutTrongApp tieuDe="Đổi ảnh đại diện" className="rounded-full">
          <AnhHoSo anh={p.anh} co={84} sua />
        </NutTrongApp>
      </div>
      <label className="mb-[14px] block">
        <span className="mb-[6px] block text-[12px] leading-[17px] font-medium" style={{ color: KINH.chuMo }}>Tên</span>
        <input value={ten} onChange={(e) => setTen(e.target.value)} autoComplete="name" autoCapitalize="words" className={o} style={{ borderColor: KINH.vien, background: KINH.mat }} />
      </label>
      <label className="mb-[14px] block">
        <span className="mb-[6px] block text-[12px] leading-[17px] font-medium" style={{ color: KINH.chuMo }}>Số điện thoại</span>
        <input value={sdt} onChange={(e) => setSdt(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" className={o} style={{ borderColor: KINH.vien, background: KINH.mat }} />
      </label>
      <HangChip nhan="Vùng đang tập" gt={vung} ds={p.dsVung} doi={setVung} />
      <HangChip nhan="Mục tiêu tập luyện" gt={mucTieu} ds={p.dsMucTieu} doi={setMucTieu} />
      <button
        type="button"
        onClick={() => void luu()}
        disabled={dang}
        className="mt-2 flex w-full items-center justify-center rounded-[14px] px-5 py-[15px] text-[16px] leading-5 font-semibold text-white active:opacity-85 disabled:opacity-45"
        style={{ background: KINH.xanh }}
      >
        {dang ? <span className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : "Lưu thay đổi"}
      </button>
      {loi ? <BaoTin tieuDe="Có lỗi xảy ra, vui lòng thử lại." noiDung="Vui lòng thử lại." dong={() => setLoi(false)} /> : null}
    </main>
  );
}

/** SelectRow + OptionChip. */
function HangChip({ nhan, gt, ds, doi }: { nhan: string; gt: string; ds: string[]; doi: (v: string) => void }) {
  return (
    <div className="mb-[14px]">
      <span className="mb-[6px] block text-[12px] leading-[17px] font-medium" style={{ color: KINH.chuMo }}>{nhan}</span>
      <div className="flex flex-wrap gap-2">
        {ds.map((o) => {
          const chon = gt === o;
          return (
            <button
              key={o}
              type="button"
              aria-pressed={chon}
              onClick={() => doi(o)}
              className="truncate rounded-full px-[14px] py-2 text-[12px] leading-[17px] font-semibold"
              style={{ border: `${chon ? 2 : 1}px solid ${chon ? KINH.xanh : KINH.vien}`, background: chon ? KINH.noi : KINH.mat, color: chon ? KINH.xanh : "#fff" }}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}
