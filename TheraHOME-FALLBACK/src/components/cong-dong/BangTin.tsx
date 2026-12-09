/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { diemDanh, layDiemDanh, taiThemBai, thamGiaThuThach } from "@/app/(app)/cong-dong/hanh-dong";
import type { ThanhVien, ThuThach } from "@/app/(app)/cong-dong/du-lieu";
import { AnhHoSo } from "./AnhDaiDien";
import { DanhSachBai } from "./DanhSachBai";
import { BaoTin } from "./HopThoai";
import { CO_TRONG_APP, MAU, type Bai } from "./chung";

/* Phần client của tab Cộng đồng: tiêu đề + chuông + nút viết, dải thành
 * viên (CommunityStories), băng ngữ cảnh, thử thách (ChallengeBanner), thẻ
 * soạn bài, bảng tin, và các sheet điểm danh / thành viên / chia sẻ.
 * Nguồn: TheraHOME-APP/app/(tabs)/community/index.tsx. (09/12/2026) */

const CHIP = [
  { loai: "image", icon: "image", mau: "#A78BFA", nhan: "Ảnh" },
  { loai: "image", icon: "film", mau: "#22D3EE", nhan: "Video" },
  { loai: "progress", icon: "activity", mau: "#F472B6", nhan: "Tiến trình" },
  { loai: "exercise", icon: "calendar", mau: "#FBBF24", nhan: "Bài tập" },
];

export function BangTin(p: {
  uid: string;
  bai: Bai[];
  camXuc: Record<string, string>;
  luu: string[];
  het: boolean;
  loi: boolean;
  noiBat: ThanhVien[];
  thuThach: ThuThach | null;
  chuaDoc: number;
  daDiemDanh: boolean;
  anhCuaToi: string | null;
  ngCanh: "ad" | "blog" | null;
}) {
  const router = useRouter();
  const [them, setThem] = useState<{ bai: Bai[]; camXuc: Record<string, string>; luu: string[] }>({ bai: [], camXuc: {}, luu: [] });
  const [het, setHet] = useState(p.het);
  const [dangTai, setDangTai] = useState(false);
  const [hienNgCanh, setHienNgCanh] = useState(true);
  const [hienThuThach, setHienThuThach] = useState(true);
  const [chiaSe, setChiaSe] = useState(false);
  const [moDiemDanh, setMoDiemDanh] = useState(false);
  const [daDiemDanh, setDaDiemDanh] = useState(p.daDiemDanh);
  const [thanhVien, setThanhVien] = useState<(ThanhVien & { hang: number }) | null>(null);
  const day = useRef<HTMLDivElement>(null);

  // Tải thêm khi gần cuối (onEndReached 0.5 của FlatList ≈ cách đáy nửa màn hình).
  useEffect(() => {
    const el = day.current;
    if (!el || het) return;
    const ob = new IntersectionObserver(
      (e) => {
        if (!e[0].isIntersecting || dangTai) return;
        setDangTai(true);
        taiThemBai(p.bai.length + them.bai.length)
          .then((kq) => {
            setThem((t) => {
              const co = new Set([...p.bai, ...t.bai].map((b) => b.id));
              return { bai: [...t.bai, ...kq.bai.filter((b) => !co.has(b.id))], camXuc: { ...t.camXuc, ...kq.camXuc }, luu: [...t.luu, ...kq.luu] };
            });
            setHet(kq.het);
          })
          .catch(() => setHet(true))
          .finally(() => setDangTai(false));
      },
      { rootMargin: "0px 0px 50% 0px" },
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [het, dangTai, p.bai, them.bai.length]);

  const tatCa = [...p.bai, ...them.bai.filter((b) => !p.bai.some((x) => x.id === b.id))];

  return (
    <div className="troi-cong-dong mep-duoi min-h-dvh">
      <main className="mx-auto w-full max-w-[34rem] px-[14px] pt-[max(12px,env(safe-area-inset-top))]" style={{ paddingBottom: "calc(var(--nav-cao) + 90px)" }}>
        {/* Tiêu đề trái; chuông + viết bài phải. */}
        <div className="flex items-center justify-between pt-3">
          <h1 className="text-[30px] leading-[36px] font-bold tracking-[-0.6px]">Cộng Đồng</h1>
          <div className="flex items-center gap-[10px]">
            <Link href="/thong-bao?pham-vi=cong-dong" aria-label="Thông báo" className="relative grid size-11 place-items-center rounded-full active:opacity-60" style={{ background: MAU.noi }}>
              <Icon name="bell" size={21} color="#fff" />
              {p.chuaDoc > 0 ? (
                <span
                  className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 px-[5px] text-[11px] leading-[14px] font-bold text-white"
                  style={{ background: MAU.huyHieu, borderColor: MAU.troi[1] }}
                >
                  {p.chuaDoc > 9 ? "9+" : p.chuaDoc}
                </span>
              ) : null}
            </Link>
            <Link href="/cong-dong/viet" aria-label="Tạo bài viết" className="grid size-10 place-items-center rounded-full active:opacity-75" style={{ background: MAU.timDam }}>
              <Icon name="plus" size={21} color="#fff" strokeWidth={2.6} />
            </Link>
          </div>
        </div>

        <DaiThanhVien
          anhCuaToi={p.anhCuaToi}
          ds={p.noiBat}
          daDiemDanh={daDiemDanh}
          moDiemDanh={() => setMoDiemDanh(true)}
          moThanhVien={(m, i) => setThanhVien({ ...m, hang: i + 1 })}
        />

        {hienNgCanh && p.ngCanh ? (
          <div className="mt-[14px] flex items-center gap-[10px] rounded-[14px] border p-3" style={{ background: MAU.noi, borderColor: MAU.timDam }}>
            <Icon name={p.ngCanh === "ad" ? "megaphone" : "book"} size={18} color={MAU.timDam} />
            <span className="flex-1 text-[16px] leading-[23px] font-semibold" style={{ color: MAU.tim }}>
              {p.ngCanh === "ad" ? "Ưu đãi từ TheraHOME" : "Bài viết từ TheraHOME"}
            </span>
            <button type="button" aria-label="Ẩn thông báo" onClick={() => setHienNgCanh(false)}>
              <Icon name="x" size={18} color={MAU.tim} />
            </button>
          </div>
        ) : null}

        {hienThuThach && p.thuThach ? <BangThuThach tt={p.thuThach} an={() => setHienThuThach(false)} /> : null}

        {/* Thẻ soạn bài: dòng gợi ý mở hộp "Chia sẻ với cộng đồng", 4 chip vào thẳng màn viết. */}
        <div className="mt-4 mb-3 flex flex-col gap-3 rounded-[20px] border px-[14px] py-3" style={{ background: MAU.mat, borderColor: MAU.vien }}>
          <button type="button" onClick={() => setChiaSe(true)} className="flex items-center gap-3 text-left">
            <AnhHoSo anh={p.anhCuaToi} co={38} />
            <span className="min-w-0 flex-1 truncate text-[16px] leading-[23px]" style={{ color: MAU.chuNhat }}>
              Chia sẻ hành trình hôm nay?
            </span>
            <Icon name="image" size={21} color={MAU.chuNhat} strokeWidth={1.9} />
          </button>
          <div className="-mr-[14px] flex gap-2 overflow-x-auto pr-[14px] [scrollbar-width:none]">
            {CHIP.map((c) => (
              <Link
                key={c.nhan}
                href={`/cong-dong/viet?loai=${c.loai}`}
                className="flex shrink-0 items-center gap-[6px] rounded-[12px] px-3 py-[9px] active:opacity-60"
                style={{ background: MAU.noi }}
              >
                <Icon name={c.icon} size={16} color={c.mau} strokeWidth={2.2} />
                <span className="text-[12px] leading-[17px] font-semibold">{c.nhan}</span>
              </Link>
            ))}
          </div>
        </div>

        {p.loi ? (
          <div className="mt-[14px] flex items-center gap-[10px] rounded-[14px] p-3" style={{ background: MAU.noi }}>
            <Icon name="activity" size={20} color={MAU.do} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[16px] leading-[23px] font-semibold">Không thể tải bảng tin</span>
              <span className="text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>Kiểm tra kết nối rồi thử lại.</span>
            </div>
            <button type="button" aria-label="Tải lại bảng tin" onClick={() => router.refresh()} className="grid size-11 place-items-center">
              <Icon name="rotate-ccw" size={19} color={MAU.timDam} />
            </button>
          </div>
        ) : null}

        <DanhSachBai
          uid={p.uid}
          bai={tatCa}
          camXuc={{ ...p.camXuc, ...them.camXuc }}
          luu={[...p.luu, ...them.luu]}
          rong={
            p.loi ? null : (
              <div className="mt-7 flex flex-col items-center gap-[10px] rounded-[18px] p-6" style={{ background: MAU.noi }}>
                <span className="grid size-[52px] place-items-center rounded-full" style={{ background: MAU.noi }}>
                  <Icon name="users" size={25} color={MAU.timDam} />
                </span>
                <span className="text-center text-[16px] leading-[23px] font-semibold">Chưa có bài viết nào</span>
                <Link href="/cong-dong/viet" className="mt-1 flex min-h-11 items-center gap-[7px] rounded-[22px] px-[18px] text-[14px] font-semibold text-white" style={{ background: MAU.timDam }}>
                  <Icon name="plus" size={17} color="#fff" />
                  Tạo bài viết đầu tiên
                </Link>
              </div>
            )
          }
        />

        <div ref={day} />
        {dangTai ? (
          <div className="flex flex-col items-center gap-2 py-5">
            <span className="size-5 animate-spin rounded-full border-2 border-t-transparent" style={{ borderColor: MAU.timDam, borderTopColor: "transparent" }} />
            <span className="text-[14px]" style={{ color: MAU.chuNhat }}>Đang tải thêm…</span>
          </div>
        ) : tatCa.length ? (
          <p className="py-[22px] text-center text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>
            Bạn đã xem hết các bài viết mới.
          </p>
        ) : null}
      </main>

      {chiaSe ? <HopChiaSe dong={() => setChiaSe(false)} chiaSe={() => router.push("/cong-dong/viet")} /> : null}
      {moDiemDanh ? (
        <TamDiemDanh
          dong={() => setMoDiemDanh(false)}
          xong={() => {
            setDaDiemDanh(true);
            setMoDiemDanh(false);
          }}
        />
      ) : null}
      {thanhVien ? <TamThanhVien m={thanhVien} dong={() => setThanhVien(null)} /> : null}
    </div>
  );
}

/* ---------- CommunityStories -------------------------------------------- */

const VONG: [string, string][] = [
  ["#A78BFA", "#EC4899"],
  ["#22D3EE", "#3B82F6"],
  ["#FBBF24", "#F97316"],
  ["#34D399", "#14B8A6"],
  ["#F472B6", "#8B5CF6"],
  ["#60A5FA", "#A78BFA"],
];
const VONG_CO = 68;

function Vong({ i, sang, children }: { i: number; sang?: boolean; children: React.ReactNode }) {
  const [tu, den] = VONG[i % VONG.length];
  const day = sang ? 3.4 : 2.4;
  const anh = VONG_CO - 2.4 * 2 - 6;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: VONG_CO, height: VONG_CO }}>
      {/* Viền gradient = nền gradient tròn, khoét giữa bằng mask. */}
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background: `linear-gradient(135deg, ${tu}, ${den})`,
          WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - ${day}px), #000 calc(100% - ${day}px))`,
          mask: `radial-gradient(farthest-side, transparent calc(100% - ${day}px), #000 calc(100% - ${day}px))`,
        }}
      />
      <span className="grid place-items-center overflow-hidden rounded-full" style={{ width: anh, height: anh, background: MAU.noi }}>
        {children}
      </span>
    </span>
  );
}

function DaiThanhVien({
  anhCuaToi,
  ds,
  daDiemDanh,
  moDiemDanh,
  moThanhVien,
}: {
  anhCuaToi: string | null;
  ds: ThanhVien[];
  daDiemDanh: boolean;
  moDiemDanh: () => void;
  moThanhVien: (m: ThanhVien, i: number) => void;
}) {
  const anh = (u: string | null) => (u ? <img src={u} alt="" className="size-full object-cover" /> : <Icon name="user" size={(VONG_CO - 10.8) * 0.46} color={MAU.chuNhat} />);
  return (
    <div className="-mx-[14px] mt-[14px] flex gap-3 overflow-x-auto px-[14px] [scrollbar-width:none]">
      <button type="button" aria-label="Điểm danh hôm nay" onClick={moDiemDanh} className="flex w-[68px] shrink-0 flex-col items-center gap-[6px] active:opacity-65">
        <span className="relative">
          <Vong i={0} sang={daDiemDanh}>{anh(anhCuaToi)}</Vong>
          <span
            className="absolute -right-px -bottom-px grid size-[22px] place-items-center rounded-full border-2"
            style={{ background: daDiemDanh ? MAU.xanh : MAU.timDam, borderColor: MAU.troi[1] }}
          >
            <Icon name={daDiemDanh ? "check" : "plus"} size={13} color="#fff" strokeWidth={3} />
          </span>
        </span>
        <span className="max-w-[68px] truncate text-center text-[12px] leading-[17px] font-medium">Bạn</span>
      </button>
      {ds.map((m, i) => (
        <button key={m.id} type="button" aria-label={m.ten} onClick={() => moThanhVien(m, i)} className="flex w-[68px] shrink-0 flex-col items-center gap-[6px] active:opacity-65">
          <span className="relative">
            <Vong i={i + 1} sang={m.diemDanh}>{anh(m.anh)}</Vong>
            {m.diemDanh ? (
              <span className="absolute -right-px -bottom-px grid size-[21px] place-items-center rounded-full border-2" style={{ background: MAU.xanh, borderColor: MAU.troi[1] }}>
                <Icon name="check" size={12} color="#fff" strokeWidth={3} />
              </span>
            ) : null}
          </span>
          <span className="max-w-[68px] truncate text-center text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuMo }}>
            {m.ten}
          </span>
        </button>
      ))}
    </div>
  );
}

/* ---------- ChallengeBanner --------------------------------------------- */

function BangThuThach({ tt, an }: { tt: ThuThach; an: () => void }) {
  const [daThamGia, setDaThamGia] = useState(tt.daThamGia);
  const [soNguoi, setSoNguoi] = useState(tt.soNguoi);
  const [baoApp, setBaoApp] = useState(false);
  const [dang, chay] = useTransition();
  const router = useRouter();
  const nut = "mt-[10px] flex w-full items-center justify-center rounded-full py-[10px] text-[12px] leading-[17px] font-semibold";
  return (
    <div className="mt-4 rounded-[20px] border p-4" style={{ background: MAU.mat, borderColor: MAU.vien }}>
      <div className="flex items-center gap-2">
        <span className="text-[20px]">{tt.icon}</span>
        <span className="flex-1 text-[16px] leading-[23px] font-semibold">{tt.ten}</span>
        <button type="button" aria-label="Ẩn thử thách" onClick={an}>
          <Icon name="x" size={18} color={MAU.chuNhat} />
        </button>
      </div>
      {tt.moTa ? <p className="mt-1 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>{tt.moTa}</p> : null}
      <p className="mt-[6px] text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>
        {soNguoi.toLocaleString("vi-VN")} người đang tham gia
      </p>
      {tt.daXong ? (
        <button type="button" onClick={() => router.push("/cong-dong/viet")} className={nut} style={{ background: MAU.timDam, color: "#fff" }}>
          🎉 Đã hoàn thành · Chia sẻ thành tích
        </button>
      ) : daThamGia && tt.duDieuKien ? (
        // Đánh dấu hoàn thành chưa có lệnh ghi hộ trên web (web_ghi_ho không có).
        <button type="button" onClick={() => setBaoApp(true)} className={nut} style={{ background: MAU.timDam, color: "#fff" }}>
          Đánh dấu hoàn thành
        </button>
      ) : daThamGia ? (
        <div className={nut} style={{ background: MAU.noi, color: MAU.chuMo }}>
          Đã tham gia
        </div>
      ) : (
        <button
          type="button"
          disabled={dang}
          onClick={() => {
            setDaThamGia(true);
            setSoNguoi((n) => n + 1);
            chay(async () => {
              const kq = await thamGiaThuThach(tt.id).catch(() => ({ loi: "x" }));
              if (kq.loi) {
                setDaThamGia(false);
                setSoNguoi((n) => n - 1);
              }
            });
          }}
          className={nut}
          style={{ background: MAU.timDam, color: "#fff" }}
        >
          Tham gia
        </button>
      )}
      {baoApp ? <BaoTin tieuDe="Đánh dấu hoàn thành" noiDung={CO_TRONG_APP} dong={() => setBaoApp(false)} /> : null}
    </div>
  );
}

/* ---------- Sheet đáy chung (CheckInSheet / MemberStreakSheet) ---------- */

function TamDay({ dong, children }: { dong: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && dong();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [dong]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" style={{ background: "rgba(8,6,16,0.6)" }} onClick={dong}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[34rem] rounded-t-[26px] border px-5 pt-[10px]"
        style={{ background: MAU.menu, borderColor: MAU.vien, paddingBottom: "calc(34px + env(safe-area-inset-bottom))", animation: "tamLen 220ms ease-out" }}
      >
        <div className="mx-auto mb-4 h-1 w-[38px] rounded-sm" style={{ background: MAU.vien }} />
        {children}
      </div>
      <style>{`@keyframes tamLen{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}`}</style>
    </div>
  );
}

const TAM_TRANG = [
  { khoa: "easy", emoji: "😊", nhan: "Dễ chịu" },
  { khoa: "normal", emoji: "😐", nhan: "Bình thường" },
  { khoa: "hard", emoji: "😣", nhan: "Khó chịu" },
];

function TamDiemDanh({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [tt, setTt] = useState<{ daDiemDanh: boolean; ngay: number | null } | null>(null);
  const [tamTrang, setTamTrang] = useState("easy");
  const [chiaSe, setChiaSe] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [dang, chay] = useTransition();
  useEffect(() => {
    layDiemDanh()
      .then((d) => {
        setTt(d);
        if (d.tamTrang) setTamTrang(d.tamTrang);
        setChiaSe(d.chiaSe);
      })
      .catch(() => setTt({ daDiemDanh: false, ngay: null }));
  }, []);
  return (
    <TamDay dong={dong}>
      <div className="flex items-center gap-[10px]">
        <h2 className="flex-1 text-[18px] leading-[24px] font-semibold">Điểm danh hôm nay</h2>
        {tt?.daDiemDanh ? (
          <span className="flex items-center gap-[5px] rounded-full px-[10px] py-[6px] text-[12px] leading-[17px] font-medium" style={{ background: MAU.noi, color: MAU.chuMo }}>
            <Icon name="check" size={13} color={MAU.xanh} strokeWidth={3} />
            Đã điểm danh hôm nay
          </span>
        ) : null}
      </div>
      <p className="mt-[18px] mb-2 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>Cảm nhận hôm nay</p>
      <div className="flex gap-[10px]">
        {TAM_TRANG.map((m) => {
          const chon = m.khoa === tamTrang;
          return (
            <button
              key={m.khoa}
              type="button"
              aria-pressed={chon}
              onClick={() => setTamTrang(m.khoa)}
              className="flex flex-1 flex-col items-center gap-1 rounded-[16px] border-[1.5px] py-[14px] active:opacity-70"
              style={{ background: chon ? MAU.timNhat : MAU.noi, borderColor: chon ? MAU.tim : "transparent" }}
            >
              <span className="text-[26px] leading-[32px]">{m.emoji}</span>
              <span className="truncate text-[12px] leading-[17px] font-medium" style={{ color: chon ? MAU.chu : MAU.chuMo }}>{m.nhan}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-[18px] mb-2 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>Tiến độ</p>
      <div className="flex items-center gap-[10px] rounded-[16px] p-[14px]" style={{ background: MAU.noi }}>
        <Icon name="calendar" size={18} color={MAU.tim} />
        <span className="flex-1 text-[16px] leading-[23px] font-semibold">
          {tt == null ? "…" : tt.ngay != null ? `Đã hoàn thành ngày ${tt.ngay}` : "Chưa hoàn thành ngày nào"}
        </span>
      </div>
      <button type="button" role="switch" aria-checked={chiaSe} onClick={() => setChiaSe((v) => !v)} className="mt-[18px] flex min-h-12 w-full items-center gap-[14px] text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] leading-[23px] font-semibold">Hiển thị trong cộng đồng</span>
          <span className="mt-0.5 block text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>
            Bài điểm danh sẽ hiện trên bảng tin để mọi người cổ vũ.
          </span>
        </span>
        <CongTac bat={chiaSe} mau={MAU.timDam} tat={MAU.noi} />
      </button>
      {loi ? <p className="mt-1 text-[14px]" style={{ color: MAU.do }}>{loi}</p> : null}
      <button
        type="button"
        disabled={dang}
        onClick={() => {
          setLoi(null);
          chay(async () => {
            const kq = await diemDanh(tamTrang, chiaSe).catch(() => ({ loi: "x" }));
            if (kq.loi) setLoi("Không thể điểm danh, thử lại nhé");
            else xong();
          });
        }}
        className="mt-[18px] flex min-h-[52px] w-full items-center justify-center rounded-[18px] text-[16px] leading-[21px] font-bold text-white disabled:opacity-60"
        style={{ background: MAU.timDam }}
      >
        {dang ? "…" : tt?.daDiemDanh ? "Cập nhật điểm danh" : "Điểm danh"}
      </button>
    </TamDay>
  );
}

/** Công tắc kiểu iOS (Switch của RN). */
export function CongTac({ bat, mau, tat }: { bat: boolean; mau: string; tat: string }) {
  return (
    <span className="relative inline-block h-[31px] w-[51px] shrink-0 rounded-full transition-colors" style={{ background: bat ? mau : tat }}>
      <span className="absolute top-[2px] size-[27px] rounded-full bg-white shadow transition-[left]" style={{ left: bat ? 22 : 2 }} />
    </span>
  );
}

function TamThanhVien({ m, dong }: { m: ThanhVien & { hang: number }; dong: () => void }) {
  const so = [
    { icon: "flame", mau: "#FB923C", gt: String(m.chuoi), nhan: "ngày liên tiếp" },
    { icon: "dumbbell", mau: "#22D3EE", gt: String(m.soBuoi), nhan: "buổi đã tập" },
    { icon: "crown", mau: "#FBBF24", gt: `#${m.hang}`, nhan: "Chăm chỉ nhất" },
  ];
  return (
    <TamDay dong={dong}>
      <div className="mt-0.5 flex items-center gap-[14px]">
        <span className="grid size-16 place-items-center overflow-hidden rounded-full border-[2.4px]" style={{ borderColor: m.diemDanh ? MAU.xanh : MAU.tim, background: MAU.noi }}>
          {m.anh ? <img src={m.anh} alt="" className="size-[60px] rounded-full object-cover" /> : <Icon name="user" size={30} color={MAU.chuNhat} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[18px] leading-[24px] font-semibold">{m.ten}</div>
          <div className="mt-0.5 line-clamp-2 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>
            {m.diemDanh ? "Đã điểm danh hôm nay" : "Đang cùng bạn duy trì lộ trình mỗi ngày."}
          </div>
        </div>
      </div>
      <div className="mt-5 flex gap-[10px]">
        {so.map((s) => (
          <div key={s.nhan} className="flex flex-1 flex-col items-center gap-[3px] rounded-[16px] py-[14px]" style={{ background: MAU.noi }}>
            <Icon name={s.icon} size={18} color={s.mau} strokeWidth={2.2} />
            <span className="text-[21px] leading-[26px] font-bold">{s.gt}</span>
            <span className="truncate text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuMo }}>{s.nhan}</span>
          </div>
        ))}
      </div>
      <Link href={`/cong-dong/nguoi/${m.id}`} className="mt-[14px] flex min-h-12 items-center justify-center gap-1 text-[16px] font-semibold active:opacity-60" style={{ color: MAU.tim }}>
        Xem hồ sơ
        <Icon name="chevron-right" size={18} color={MAU.tim} />
      </Link>
    </TamDay>
  );
}

/* ---------- ShareStoryModal --------------------------------------------- */

function HopChiaSe({ dong, chiaSe }: { dong: () => void; chiaSe: () => void }) {
  const [baoApp, setBaoApp] = useState(false);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-6" style={{ background: "rgba(22,33,58,0.45)" }} onClick={dong}>
      <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-[30rem] rounded-[22px] border p-5" style={{ background: MAU.menu, borderColor: MAU.vien, boxShadow: "0 10px 20px rgba(0,0,0,0.55)" }}>
        <button type="button" aria-label="Đóng" onClick={dong} className="absolute top-3 right-3 grid size-8 place-items-center rounded-full" style={{ background: MAU.noi }}>
          <Icon name="x" size={16} color={MAU.chuMo} />
        </button>
        <h2 className="mb-2 pr-[30px] text-[18px] leading-[24px] font-semibold">Chia sẻ với cộng đồng</h2>
        <p className="text-[16px] leading-[21px]" style={{ color: MAU.chuMo }}>
          Nếu bạn hài lòng với lộ trình hiện tại, hãy chia sẻ câu chuyện cá nhân để lan tỏa đến mọi người. Nếu chưa hài lòng, bạn có thể liên hệ trực tiếp để được hỗ trợ và tinh chỉnh thêm.
        </p>
        <div className="mt-5 flex flex-col gap-[10px]">
          {/* "Tôi muốn hỗ trợ thêm" mở chat với chuyên viên — chat chỉ có trong app. */}
          <button type="button" onClick={() => setBaoApp(true)} className="min-h-[50px] rounded-[16px] text-[16px] leading-5 font-semibold active:opacity-70" style={{ background: MAU.noi }}>
            Tôi muốn hỗ trợ thêm
          </button>
          <button type="button" onClick={chiaSe} className="min-h-[50px] rounded-[16px] text-[16px] leading-5 font-semibold text-white active:opacity-80" style={{ background: MAU.timDam }}>
            Chia sẻ
          </button>
        </div>
      </div>
      {baoApp ? <BaoTin tieuDe="Trò chuyện với chuyên viên" noiDung={CO_TRONG_APP} dong={() => setBaoApp(false)} /> : null}
    </div>
  );
}
