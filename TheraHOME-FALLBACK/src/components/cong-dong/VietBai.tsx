"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { dangBaiDayDu } from "@/app/(app)/cong-dong/hanh-dong";
import { AnhHoSo } from "./AnhDaiDien";
import { TheTienDo } from "./TheTienDo";
import { BaoTin, XacNhan } from "./HopThoai";
import { CO_TRONG_APP, MAU, loiDeHieu, type AnhChup } from "./chung";

/* Màn Tạo bài viết — TheraHOME-APP/app/community/create.tsx.
 * Đầu: nút đóng tròn 44, tiêu đề giữa, viên "Chia sẻ" tím. Hàng người dùng
 * (ô hỏi tên nếu chưa có tên, viên gắn giai đoạn), thẻ tiến trình, ô chữ
 * 20px tối đa 3000 ký tự, đáy là 4 công cụ + link "Quy định cộng đồng".
 *
 * Ảnh/video phải tải lên Supabase Storage — web không gọi Supabase, nên hai
 * công cụ đó vẫn ở chỗ cũ nhưng bấm vào thì báo "Có trong app". (09/12/2026) */

type Loai = "text" | "image" | "progress" | "exercise";

export function VietBai({
  ten,
  tenDuPhong,
  anh,
  anhChup,
  giaiDoan,
  loaiDau,
  thanhTich,
  chuDau,
}: {
  ten: string | null;
  tenDuPhong: string;
  anh: string | null;
  anhChup: AnhChup | null;
  giaiDoan: string | null;
  loaiDau: Loai;
  thanhTich: boolean;
  chuDau: string;
}) {
  const router = useRouter();
  const canTen = !ten;
  const [tenNhap, setTenNhap] = useState("");
  const [loai, setLoai] = useState<Exclude<Loai, "image">>(loaiDau === "image" ? "text" : loaiDau);
  const [chu, setChu] = useState(chuDau);
  const [ganGD, setGanGD] = useState(thanhTich);
  const [baoApp, setBaoApp] = useState(loaiDau === "image");
  const [hoiBo, setHoiBo] = useState(false);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [daGui, setDaGui] = useState(false);

  const tenHien = ten ?? tenDuPhong;
  const anhChupHien = (loai === "progress" || loai === "exercise") && anhChup ? anhChup : null;
  const coNoiDung = loai === "progress" || loai === "exercise" ? !!anhChupHien : !!chu.trim();
  const tenXong = !canTen || tenNhap.trim().length >= 2;
  const guiDuoc = coNoiDung && tenXong && !dang;

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && dong();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  function ve() {
    if (window.history.length > 1) router.back();
    else router.push("/cong-dong");
  }

  function dong() {
    if (!chu.trim() || chu === chuDau) ve();
    else setHoiBo(true);
  }

  async function gui() {
    if (!guiDuoc) return;
    setDang(true);
    setLoi(null);
    const kq = await dangBaiDayDu({ noiDung: chu, loai, ganGiaiDoan: ganGD, ten: canTen ? tenNhap : undefined }).catch(() => ({ loi: "x" }));
    setDang(false);
    if (kq.loi) setLoi(kq.loi === "name_required" ? "Bạn muốn hiện tên gì với cộng đồng?" : loiDeHieu(kq.loi));
    else setDaGui(true);
  }

  const congCu = (icon: string, nhan: string, bam: () => void, mau: string, tat = false) => (
    <button type="button" aria-label={nhan} disabled={tat} onClick={bam} className="grid size-11 place-items-center active:opacity-55">
      <Icon name={icon} size={27} color={tat ? MAU.chuNhat : mau} strokeWidth={1.9} />
    </button>
  );

  return (
    <div className="troi-cong-dong flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-[34rem] flex-1 flex-col" style={{ paddingBottom: "calc(var(--nav-cao) + 12px)" }}>
        <header className="flex items-center justify-between border-b px-5 pb-3" style={{ paddingTop: "calc(env(safe-area-inset-top) + 10px)", borderColor: "transparent" }}>
          <button type="button" aria-label="Đóng" onClick={dong} className="grid size-11 place-items-center rounded-full" style={{ background: MAU.noi }}>
            <Icon name="x" size={17} color="#fff" />
          </button>
          <h1 className="text-[18px] leading-[24px] font-bold tracking-[-0.2px]">Tạo bài viết</h1>
          <button
            type="button"
            disabled={!guiDuoc}
            onClick={() => void gui()}
            className="rounded-full px-5 py-[9px] text-[15px] leading-[19px] font-bold text-white disabled:opacity-40"
            style={{ background: MAU.timDam }}
          >
            Chia sẻ
          </button>
        </header>

        <main className="flex-1 p-5">
          {thanhTich ? (
            <div className="mb-4 flex items-center gap-[10px] rounded-[16px] border p-[13px]" style={{ background: MAU.noi, borderColor: MAU.timDam }}>
              <span className="text-[27px]">🎉</span>
              <div className="flex-1">
                <div className="text-[16px] leading-[23px] font-semibold" style={{ color: MAU.tim }}>Thành tích mới!</div>
                <div className="mt-0.5 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>TheraHOME đã tạo sẵn một card đẹp để bạn chia sẻ với cộng đồng.</div>
              </div>
            </div>
          ) : null}

          <div className="flex items-center gap-[10px]">
            <AnhHoSo anh={anh} co={40} />
            <div className="min-w-0 flex-1">
              {canTen ? (
                <>
                  <input
                    value={tenNhap}
                    onChange={(e) => setTenNhap(e.target.value)}
                    placeholder="Ví dụ: Minh Anh"
                    maxLength={40}
                    aria-label="Bạn muốn hiện tên gì với cộng đồng?"
                    className="w-full border-b bg-transparent text-[16px] leading-[23px] font-bold outline-none placeholder:font-semibold placeholder:text-[rgba(255,255,255,0.55)]"
                    style={{ borderColor: MAU.noi }}
                  />
                  <p className="mt-1 text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuMo }}>
                    Tên này hiện trên bài của bạn. Đổi lại bất cứ lúc nào trong Hồ sơ.
                  </p>
                </>
              ) : (
                <div className="text-[16px] leading-[23px] font-bold">{tenHien}</div>
              )}
              {giaiDoan ? (
                <button type="button" onClick={() => setGanGD((v) => !v)} className="mt-1 flex max-w-full items-center gap-1 rounded-full px-[10px] py-1" style={{ background: MAU.noi }}>
                  <span className="truncate text-[12px] leading-[17px] font-medium" style={{ color: ganGD ? MAU.tim : MAU.chuMo }}>
                    {ganGD ? `Gắn ${giaiDoan}` : "Không gắn giai đoạn"}
                  </span>
                  <Icon name="chevron-down" size={12} color={ganGD ? MAU.tim : MAU.chuMo} />
                </button>
              ) : null}
            </div>
          </div>

          {anhChupHien ? <TheTienDo loai={loai} s={anhChupHien} /> : null}

          <textarea
            value={chu}
            onChange={(e) => setChu(e.target.value)}
            maxLength={3000}
            placeholder={anhChupHien ? "Thêm vài dòng cảm nghĩ (tùy chọn)..." : `${tenHien} ơi, bạn đang nghĩ gì thế?`}
            className="mt-4 w-full resize-none bg-transparent text-[20px] leading-[27px] outline-none placeholder:text-[rgba(255,255,255,0.55)] [field-sizing:content]"
            style={{ minHeight: anhChupHien ? 70 : 140 }}
          />
          <p className="mt-1 mb-2 text-right text-[12px] leading-[17px] font-medium" style={{ color: chu.length > 2800 ? MAU.huyHieu : MAU.chuNhat }}>
            {chu.length}/3000
          </p>
          {loi ? <p className="text-[14px]" style={{ color: MAU.do }}>{loi}</p> : null}
        </main>

        <footer className="px-5 pb-4">
          <div className="flex items-center justify-between border-t pt-2 pb-0.5" style={{ borderColor: MAU.vien }}>
            {congCu("image", "Chọn ảnh hoặc video", () => setBaoApp(true), MAU.chuMo)}
            {congCu("film", "Chọn ảnh hoặc video", () => setBaoApp(true), MAU.chuMo)}
            {congCu("activity", "Tiến trình", () => setLoai(loai === "progress" ? "text" : "progress"), loai === "progress" ? MAU.tim : MAU.chuMo, !anhChup)}
            {congCu("calendar", "Bài tập", () => setLoai(loai === "exercise" ? "text" : "exercise"), loai === "exercise" ? MAU.tim : MAU.chuMo, !anhChup)}
          </div>
          <div className="flex justify-center pt-[10px] pb-0.5">
            <Link href="/ho-so/phap-ly/community" className="text-[12px] leading-[17px] font-medium underline" style={{ color: MAU.chuNhat }}>
              Quy định cộng đồng
            </Link>
          </div>
        </footer>
      </div>

      {baoApp ? <BaoTin tieuDe="Đăng ảnh, video" noiDung={`${CO_TRONG_APP} Trên web bạn vẫn đăng được bài chữ và thẻ tiến trình.`} dong={() => setBaoApp(false)} /> : null}
      {hoiBo ? <XacNhan tieuDe="Bỏ bài viết đang soạn?" noiDung="Nội dung bạn vừa viết sẽ không được lưu." nut="Bỏ bài viết" dong={() => setHoiBo(false)} dongY={ve} /> : null}
      {daGui ? (
        <BaoTin
          tieuDe="Đã gửi bài viết"
          noiDung="Bài viết của bạn sẽ hiển thị với cộng đồng sau khi được TheraHOME duyệt."
          dong={() => {
            setDaGui(false);
            router.push("/cong-dong");
          }}
        />
      ) : null}
    </div>
  );
}
