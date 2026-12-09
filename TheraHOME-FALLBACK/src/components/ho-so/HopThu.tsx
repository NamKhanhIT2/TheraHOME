"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { docHetThongBao } from "@/app/hanh-dong";
import { docMotThongBao } from "@/app/(app)/thong-bao/hanh-dong";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { BaoTin } from "@/components/cong-dong/HopThoai";
import { CAM_XUC, CO_TRONG_APP, thoiGianTruoc } from "@/components/cong-dong/chung";

/* Phần client của TheraHOME-APP/app/notifications.tsx.
 *
 * Khác app: không có nút thùng rác — web_ghi_ho chưa có lệnh xoá thông báo
 * (thông báo tự hết sau 7 ngày). Thông báo chat mở màn chat của app → báo
 * "Có trong app". Nhóm Mới / Hôm nay / Trước đó tính theo giờ của máy khách
 * như app (startOfToday), nên chia nhóm ở client. (09/12/2026) */

export type ThongBao = {
  id: string;
  loai: string;
  tieuDe: string;
  noiDung: string;
  daDoc: boolean;
  luc: string;
  noiDen: string | null;
  tenNguoi: string | null;
  anhNguoi: string | null;
  chinhThuc: boolean;
  camXuc: string | null;
  soNguoi: number;
  tenNguoi2: string | null;
  ngayId: string | null;
  soNgay: number | null;
  sanPham: string | null;
  baiId: string | null;
  binhLuanId: string | null;
  anhBai: string | null;
};

// homeGlassColors
const M = {
  tick: "#2F8FFF",
  badge: "#FF6B6B",
  accent: "#5FB8F5",
  dotDone: "#34C76F",
  link: "#8FD8F0",
  focus: "#E5484D",
  purple: "#8B5CF6",
  mat: "rgba(20,40,56,0.38)",
  noi: "rgba(255,255,255,0.06)",
  vien: "rgba(255,255,255,0.12)",
  chuMo: "rgba(255,255,255,0.65)",
  chuNhat: "rgba(255,255,255,0.55)",
};

const KIEU: Record<string, { icon: string; mau: string }> = {
  schedule: { icon: "calendar", mau: M.tick },
  inactivity: { icon: "activity", mau: M.badge },
  ad: { icon: "megaphone", mau: M.accent },
  blog: { icon: "book", mau: M.dotDone },
  chat: { icon: "message-circle", mau: M.link },
  post_comment: { icon: "message-circle", mau: M.accent },
  comment_reply: { icon: "message-circle", mau: M.accent },
  post_reaction: { icon: "heart", mau: M.focus },
  comment_reaction: { icon: "heart", mau: M.focus },
  streak_milestone: { icon: "trending-up", mau: M.purple },
  post_moderation: { icon: "shield-check", mau: M.dotDone },
  roadmap_ready: { icon: "calendar", mau: M.tick },
};

function tieuDeXaHoi(n: ThongBao): string | null {
  const ai = n.tenNguoi?.trim() || "Ai đó";
  const ai2 = n.soNguoi >= 3 ? `${ai} và ${n.soNguoi - 1} người khác` : n.soNguoi === 2 ? `${ai} và ${n.tenNguoi2?.trim() || "Ai đó"}` : ai;
  switch (n.loai) {
    case "post_reaction": return `${ai2} đã bày tỏ cảm xúc về bài viết của bạn.`;
    case "comment_reaction": return `${ai2} đã bày tỏ cảm xúc về bình luận của bạn.`;
    case "post_comment": return `${ai} đã bình luận về bài viết của bạn:`;
    case "comment_reply": return `${ai} đã trả lời bình luận của bạn:`;
    default: return null;
  }
}

function chuDau(ten: string) {
  return ten.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join("").toUpperCase() || "T";
}

function noiDen(d: string | null, macDinh: string) {
  if (d === "community") return "/cong-dong";
  if (d === "roadmap") return "/lo-trinh";
  if (d === "home") return "/";
  if (d === "store") return "/cua-hang";
  return macDinh;
}

/** openNotification của app, đổi sang đường dẫn web; null = chỉ có trong app. */
function duongDan(n: ThongBao): string | null {
  const bl = n.binhLuanId ? `?binh-luan=${encodeURIComponent(n.binhLuanId)}` : "";
  switch (n.loai) {
    case "chat": return null;
    case "blog": return n.baiId ? `/cong-dong/${n.baiId}` : "/cong-dong?filter=official&content=blog";
    case "schedule":
      if (n.ngayId && n.sanPham) return `/ngay/${n.ngayId}`;
      return noiDen(n.noiDen, "/lo-trinh");
    case "roadmap_ready": return n.sanPham ? `/lo-trinh?sp=${encodeURIComponent(n.sanPham)}` : "/lo-trinh";
    case "ad": return noiDen(n.noiDen, "/cua-hang");
    case "post_moderation": return n.baiId ? `/cong-dong/${n.baiId}` : "/cong-dong";
    case "post_comment":
    case "comment_reply":
    case "post_reaction":
    case "comment_reaction":
      return n.baiId ? `/cong-dong/${n.baiId}${bl}` : "/";
    case "streak_milestone": return `/cong-dong/viet?thanh-tich=streak&moc=${n.tieuDe.match(/\d+/)?.[0] ?? "7"}`;
    default: return "/";
  }
}

export function HopThu({ tim, ds }: { tim: boolean; ds: ThongBao[] }) {
  const router = useRouter();
  const nhan = tim ? M.purple : M.tick;
  const nen = tim ? "#0A0912" : "#060D14"; // purpleSky[2] / sky[4] — viền huy hiệu
  const [daDoc, setDaDoc] = useState<Set<string>>(new Set());
  const [hienTruoc, setHienTruoc] = useState(2);
  const [dangTai, setDangTai] = useState(false);
  const [baoApp, setBaoApp] = useState(false);
  const [docHetDang, setDocHetDang] = useState(false);

  const list = useMemo(() => ds.map((n) => (daDoc.has(n.id) || daDoc.has("*") ? { ...n, daDoc: true } : n)), [ds, daDoc]);
  const nhom = useMemo(() => {
    const d = new Date();
    const dauNgay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const g = (n: ThongBao) => (!n.daDoc ? "new" : Date.parse(n.luc) >= dauNgay ? "today" : "earlier");
    return (
      [
        ["new", "Mới"],
        ["today", "Hôm nay"],
        ["earlier", "Trước đó"],
      ] as const
    )
      .map(([id, ten]) => ({ id, ten, ds: list.filter((n) => g(n) === id) }))
      .filter((s) => s.ds.length);
  }, [list]);
  const conChuaDoc = list.some((n) => !n.daDoc);

  function mo(n: ThongBao) {
    if (!n.daDoc) {
      setDaDoc((s) => new Set(s).add(n.id));
      void docMotThongBao(n.id).catch(() => {});
    }
    const toi = duongDan(n);
    if (toi) router.push(toi);
    else setBaoApp(true);
  }

  function docHet() {
    if (docHetDang) return;
    setDocHetDang(true);
    setDaDoc(new Set(["*"]));
    docHetThongBao()
      .catch(() => setDaDoc(new Set()))
      .finally(() => setDocHetDang(false));
  }

  function xemTruoc() {
    if (dangTai) return;
    setDangTai(true);
    setTimeout(() => {
      setHienTruoc((c) => c + 10);
      setDangTai(false);
    }, 320);
  }

  return (
    <div className={`${tim ? "troi-cong-dong" : ""} min-h-dvh pt-[env(safe-area-inset-top)]`} style={tim ? undefined : { background: nen }}>
      <div className="mx-auto max-w-[34rem]" style={{ paddingBottom: "calc(var(--nav-cao) + 40px)" }}>
        <ThanhQuayLai
          ve={tim ? "/cong-dong" : "/"}
          tieuDe="Thông báo"
          phai={
            conChuaDoc ? (
              <button type="button" onClick={docHet} disabled={docHetDang} className="py-2 pl-2 text-[14px] leading-[19px] font-semibold" style={{ color: nhan }}>
                Đọc tất cả
              </button>
            ) : null
          }
        />
        <main className="px-5">
          {nhom.length === 0 ? (
            <div className="flex flex-col items-center pt-[92px]">
              <div className="flex size-[58px] items-center justify-center rounded-full" style={{ background: M.noi }}>
                <Icon name="bell" size={25} color={nhan} />
              </div>
              <p className="mt-3 text-[16px] leading-[23px] font-semibold">Không có thông báo mới</p>
            </div>
          ) : null}
          {nhom.map((s, si) => {
            const hien = s.id === "earlier" ? s.ds.slice(0, hienTruoc) : s.ds;
            const conNua = s.id === "earlier" && s.ds.length > hien.length;
            return (
              <section key={s.id} className={si === 0 ? "mt-1.5" : "mt-[14px]"}>
                <div className="mb-2 flex items-center gap-[7px] px-0.5">
                  <span className="text-[16px] leading-[23px] font-semibold">{s.ten}</span>
                  {s.id === "new" ? (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-[10px] px-1.5 text-[11px] font-extrabold" style={{ background: nhan }}>
                      {s.ds.length}
                    </span>
                  ) : null}
                </div>
                <div className="overflow-hidden rounded-[20px] border" style={{ background: M.mat, borderColor: M.vien }}>
                  {hien.map((n, i) => (
                    <Hang key={n.id} n={n} nen={nen} nhan={nhan} cuoi={i === hien.length - 1 && !dangTai} mo={() => mo(n)} />
                  ))}
                  {dangTai
                    ? [0, 1].map((k) => (
                        <div key={k} className="flex items-start gap-[9px] py-2 pr-2 pl-3 opacity-80">
                          <div className="size-[42px] rounded-full" style={{ background: M.noi }} />
                          <div className="flex flex-1 flex-col gap-2 pt-1">
                            <div className="h-3.5 w-[58%] rounded-[7px]" style={{ background: M.noi }} />
                            <div className="h-[11px] w-[82%] rounded-md" style={{ background: M.noi }} />
                          </div>
                        </div>
                      ))
                    : null}
                </div>
                {conNua ? (
                  <button type="button" onClick={xemTruoc} disabled={dangTai} className="mx-auto mt-3 block rounded-full border px-4 py-[10px] text-[14px] leading-[19px] font-semibold" style={{ borderColor: M.vien, color: nhan }}>
                    Xem thông báo trước đó
                  </button>
                ) : null}
              </section>
            );
          })}
        </main>
      </div>
      {baoApp ? <BaoTin tieuDe="Tin nhắn hỗ trợ" noiDung={CO_TRONG_APP} dong={() => setBaoApp(false)} /> : null}
    </div>
  );
}

function Hang({ n, nen, nhan, cuoi, mo }: { n: ThongBao; nen: string; nhan: string; cuoi: boolean; mo: () => void }) {
  const kieu = KIEU[n.loai] ?? KIEU.schedule;
  const ten = n.tenNguoi || (n.loai === "chat" ? "Đội ngũ hỗ trợ TheraHOME" : "TheraHOME");
  const thuongHieu = n.chinhThuc || ["blog", "ad", "schedule", "inactivity", "streak_milestone"].includes(n.loai);
  const chuyenVien = n.loai === "chat" && !n.anhNguoi;
  const emoji = n.loai === "post_reaction" || n.loai === "comment_reaction" ? CAM_XUC.find((c) => c.khoa === n.camXuc)?.emoji : null;
  const moNgay = n.loai === "schedule" && n.soNgay != null;
  const than = moNgay ? "Bạn có thể bắt đầu bài tập tiếp theo trong lộ trình." : n.noiDung;
  const anh = n.anhNguoi ?? (thuongHieu ? "/cong-dong/icon.webp" : chuyenVien ? "/therahome-specialist.webp" : null);
  return (
    <button
      type="button"
      onClick={mo}
      className={`flex w-full items-start gap-[9px] py-2 pr-2 pl-3 text-left ${cuoi ? "" : "border-b"}`}
      style={{ borderColor: M.vien, background: n.daDoc ? "transparent" : M.noi }}
    >
      <span className="relative size-[42px] shrink-0">
        {anh ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={anh} alt="" className="size-[42px] rounded-full object-cover" style={{ background: M.noi }} />
        ) : (
          <span className="flex size-[42px] items-center justify-center rounded-full text-[14px] font-extrabold" style={{ background: M.noi, color: kieu.mau }}>
            {chuDau(ten)}
          </span>
        )}
        {emoji ? (
          <span className="absolute -right-0.5 -bottom-0.5 flex size-[22px] items-center justify-center rounded-full border-2 text-[13px]" style={{ borderColor: nen, background: nen }}>
            {emoji}
          </span>
        ) : (
          <span className="absolute -right-0.5 -bottom-0.5 flex size-[22px] items-center justify-center rounded-full border-2" style={{ borderColor: nen, background: kieu.mau }}>
            <Icon name={kieu.icon} size={14} color={nen} strokeWidth={2.4} />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[16px] leading-[23px] font-semibold">{moNgay ? `Ngày ${n.soNgay} đã được mở khóa` : (tieuDeXaHoi(n) ?? n.tieuDe)}</span>
          {!n.daDoc ? <span className="size-[7px] shrink-0 rounded-full" style={{ background: nhan }} /> : null}
        </span>
        {than ? (
          <span className="mt-0.5 line-clamp-2 text-[14px] leading-[18px]" style={{ color: M.chuMo }}>
            {than}
          </span>
        ) : null}
        <span className="mt-0.5 block text-[12px] leading-[17px] font-medium" style={{ color: M.chuNhat }}>
          {thoiGianTruoc(n.luc)}
        </span>
      </span>
      {n.anhBai ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={n.anhBai} alt="" className="ml-1 size-10 shrink-0 rounded-lg object-cover" style={{ background: M.noi }} />
      ) : null}
    </button>
  );
}
