"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { anBai, chanNguoi, luuBai, xoaBai } from "@/app/hanh-dong";
import { datCamXucBai } from "@/app/(app)/cong-dong/hanh-dong";
import { AnhTacGia } from "./AnhDaiDien";
import { ChuMoRong } from "./ChuMoRong";
import { LuoiAnh } from "./LuoiAnh";
import { NutCamXuc } from "./NutCamXuc";
import { TheTienDo } from "./TheTienDo";
import { TamBaoCao, Toast, XacNhan, useToast } from "./HopThoai";
import { MAU, soGon, thoiGianTruoc, type Bai, type CamXuc } from "./chung";

/* Danh sách thẻ bài + mọi thao tác trên thẻ (menu ba chấm, báo cáo, chặn,
 * xoá, lưu, thả cảm xúc, cổ vũ, chúc mừng). Dịch renderPost và các hộp
 * thoại của TheraHOME-APP/app/(tabs)/community/index.tsx; dùng chung cho
 * bảng tin và hồ sơ cộng đồng.
 *
 * Trạng thái lạc quan: giữ "đè" cục bộ theo id. Số tim hiển thị tính lại từ
 * số gốc (bỏ cảm xúc gốc của mình, cộng cảm xúc hiện tại) nên khi máy chủ
 * gửi dữ liệu mới về sau revalidate thì không bị cộng hai lần. (09/12/2026) */

export function DanhSachBai({
  uid,
  bai,
  camXuc,
  luu,
  rong,
}: {
  uid: string;
  bai: Bai[];
  camXuc: Record<string, string>;
  luu: string[];
  /** Vẽ khi danh sách rỗng (mỗi nơi có câu riêng). */
  rong?: React.ReactNode;
}) {
  const router = useRouter();
  const [, chay] = useTransition();
  const [deCamXuc, setDeCamXuc] = useState<Record<string, CamXuc | null>>({});
  const [deLuu, setDeLuu] = useState<Record<string, boolean>>({});
  const [an, setAn] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ b: Bai; x: number; y: number } | null>(null);
  const [baoCao, setBaoCao] = useState<Bai | null>(null);
  const [hoi, setHoi] = useState<{ loai: "chan" | "xoa"; b: Bai } | null>(null);
  const toast = useToast();

  const daLuuGoc = new Set(luu);
  const camXucCua = (id: string): CamXuc | null => (id in deCamXuc ? deCamXuc[id] : ((camXuc[id] as CamXuc) ?? null));
  const luuCua = (id: string) => (id in deLuu ? deLuu[id] : daLuuGoc.has(id));

  function doiCamXuc(b: Bai, c: CamXuc | null, xong?: string) {
    setDeCamXuc((m) => ({ ...m, [b.id]: c }));
    chay(async () => {
      const kq = await datCamXucBai(b.id, c).catch(() => ({ loi: "x" }));
      if (kq.loi) {
        setDeCamXuc((m) => {
          const n = { ...m };
          delete n[b.id];
          return n;
        });
        toast.hien("Không thể cập nhật cảm xúc");
      } else if (xong) toast.hien(xong);
    });
  }

  function doiLuu(b: Bai, baoToast: boolean) {
    const moi = !luuCua(b.id);
    setDeLuu((m) => ({ ...m, [b.id]: moi }));
    chay(async () => {
      const kq = await luuBai(b.id, moi).catch(() => ({ loi: "x" }));
      if (kq.loi) {
        setDeLuu((m) => ({ ...m, [b.id]: !moi }));
        toast.hien(baoToast ? "Có lỗi xảy ra, vui lòng thử lại." : "Không thể lưu bài viết");
      } else if (baoToast) toast.hien(moi ? "Đã lưu bài viết" : "Đã bỏ lưu bài viết");
    });
  }

  function anDi(id: string) {
    setAn((s) => new Set(s).add(id));
  }

  function hanhDong(b: Bai, viec: "luu" | "an" | "baoCao" | "chan" | "xoa") {
    setMenu(null);
    if (viec === "luu") doiLuu(b, true);
    else if (viec === "baoCao") setBaoCao(b);
    else if (viec === "an") {
      anDi(b.id);
      chay(async () => {
        const kq = await anBai(b.id).catch(() => ({ loi: "x" }));
        toast.hien(kq.loi ? "Có lỗi xảy ra, vui lòng thử lại." : "Đã ẩn bài viết khỏi bảng tin");
      });
    } else setHoi({ loai: viec, b });
  }

  const hien = bai.filter((b) => !an.has(b.id));

  return (
    <>
      {hien.length === 0 ? rong : null}
      {hien.map((b) => {
        const cx = camXucCua(b.id);
        const goc = (camXuc[b.id] as CamXuc | undefined) ?? null;
        const soThich = Math.max(0, b.soThich - (goc ? 1 : 0) + (cx ? 1 : 0));
        const laMoc = b.ngayMoc != null || b.giaiDoanMoc != null;
        const moBai = () => router.push(`/cong-dong/${b.id}`);
        const hoSo = b.chinhThuc ? "/cong-dong/nguoi/official" : b.tacGiaId ? `/cong-dong/nguoi/${b.tacGiaId}` : null;
        return (
          <div key={b.id} className="mb-3">
            <article
              onClick={moBai}
              className="cursor-pointer overflow-hidden rounded-[20px] border px-[14px] pt-[14px] pb-[6px]"
              style={{ background: MAU.mat, borderColor: MAU.vien }}
            >
              <div className="mb-[10px] flex items-center gap-[10px]">
                {hoSo ? (
                  <Link href={hoSo} onClick={(e) => e.stopPropagation()} className="flex min-w-0 flex-1 items-center gap-[10px]">
                    <TacGia b={b} />
                  </Link>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-[10px]">
                    <TacGia b={b} />
                  </div>
                )}
                <button
                  type="button"
                  aria-label="Tuỳ chọn bài viết"
                  className="-m-2 p-2"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenu({ b, x: e.clientX, y: e.clientY });
                  }}
                >
                  <Icon name="more-horizontal" size={18} color={MAU.chuNhat} />
                </button>
              </div>

              {b.trangThai !== "approved" ? <NhanDuyet trangThai={b.trangThai} /> : null}

              {b.chinhThuc && b.tieuDe ? <h2 className="mb-[6px] line-clamp-2 text-[18px] leading-[24px] font-semibold">{b.tieuDe}</h2> : null}
              <ChuMoRong text={b.noiDung} className={`text-[16px] leading-[21px] ${b.chinhThuc ? "font-semibold" : ""}`} />

              {b.media.length ? (
                <div className="-mx-[14px] mt-[10px] [&>div]:mt-0 [&>div]:rounded-none">
                  <LuoiAnh media={b.media} feed={b.mediaFeed} poster={b.poster} />
                </div>
              ) : null}

              {b.anhChup ? <TheTienDo loai={b.loai} s={b.anhChup} /> : null}

              {b.giaiDoanMoc ? (
                <div className="mt-[10px] inline-block rounded-[8px] px-[10px] py-[5px] text-[12px] leading-[17px] font-medium" style={{ background: MAU.noi, color: MAU.tim }}>
                  Hoàn thành {b.giaiDoanMoc}
                </div>
              ) : null}

              {b.loai === "checkin" ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    doiCamXuc(b, cx ? null : "celebrate");
                  }}
                  className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[16px] border-[1.5px] active:opacity-70"
                  style={{ background: cx ? MAU.timNhat : MAU.noi, borderColor: cx ? MAU.tim : "transparent" }}
                >
                  <span className="text-[19px] leading-[23px]">👏</span>
                  <span className="text-[16px] leading-[23px] font-semibold" style={{ color: cx ? MAU.tim : MAU.chu }}>
                    {cx ? "Đã cổ vũ" : "Cổ vũ"}
                  </span>
                </button>
              ) : null}

              {/* PostActionBar: tim (kèm số) + bình luận bên trái, lưu bên phải. */}
              <div className="-mt-1 flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-[14px]">
                  <NutCamXuc hienTai={cx} nhan={soGon(soThich)} doi={(c) => doiCamXuc(b, c)} />
                  <button type="button" aria-label={`Bình luận, ${b.soBinhLuan} bình luận`} onClick={moBai} className="flex h-11 w-10 items-center">
                    <Icon name="message-circle" size={21} color={MAU.chuMo} strokeWidth={1.9} />
                  </button>
                </div>
                <button type="button" aria-label={luuCua(b.id) ? "Đã lưu" : "Lưu bài"} aria-pressed={luuCua(b.id)} onClick={() => doiLuu(b, false)} className="flex h-11 w-11 items-center justify-end">
                  <Icon name="bookmark" size={21} color={luuCua(b.id) ? MAU.tim : MAU.chuMo} strokeWidth={luuCua(b.id) ? 2.4 : 1.9} />
                </button>
              </div>

              {laMoc && b.loai !== "checkin" ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!!cx}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!cx) doiCamXuc(b, "celebrate", "Đã chúc mừng ✓");
                    }}
                    className="mt-[6px] mb-2 rounded-full px-[14px] py-[7px] text-[12px] leading-[17px] font-medium"
                    style={cx ? { background: MAU.timDam, color: "#fff" } : { border: `1px solid ${MAU.vien}`, color: MAU.chu }}
                  >
                    {cx ? "Đã chúc mừng ✓" : "Chúc mừng"}
                  </button>
                </div>
              ) : null}
            </article>
          </div>
        );
      })}

      {menu ? (
        <MenuBai
          {...menu}
          laCuaToi={menu.b.tacGiaId === uid}
          daLuu={luuCua(menu.b.id)}
          dong={() => setMenu(null)}
          chon={(v) => hanhDong(menu.b, v)}
        />
      ) : null}

      {baoCao ? (
        <TamBaoCao
          tieuDe="Báo cáo bài viết"
          phu="Chọn lý do báo cáo"
          dong={() => setBaoCao(null)}
          chon={(lyDo) => {
            const b = baoCao;
            setBaoCao(null);
            anDi(b.id);
            chay(async () => {
              // Báo cáo xong thì ẩn luôn bài khỏi bảng tin của người báo cáo (như app).
              const kq = await anBai(b.id, lyDo).catch(() => ({ loi: "x" }));
              toast.hien(kq.loi ? "Có lỗi xảy ra, vui lòng thử lại." : "Đã ghi nhận báo cáo, cảm ơn bạn");
            });
          }}
        />
      ) : null}

      {hoi?.loai === "chan" ? (
        <XacNhan
          tieuDe="Chặn người dùng?"
          noiDung={`Bạn sẽ không còn thấy bài viết của ${hoi.b.tenTacGia}.`}
          nut="Chặn người dùng"
          dong={() => setHoi(null)}
          dongY={() => {
            const tg = hoi.b.tacGiaId;
            if (!tg) return;
            setAn((s) => new Set([...s, ...bai.filter((x) => x.tacGiaId === tg).map((x) => x.id)]));
            chay(async () => {
              const kq = await chanNguoi(tg).catch(() => ({ loi: "x" }));
              toast.hien(kq.loi ? "Có lỗi xảy ra, vui lòng thử lại." : "Đã chặn người dùng này");
            });
          }}
        />
      ) : null}

      {hoi?.loai === "xoa" ? (
        <XacNhan
          tieuDe="Xóa bài viết"
          noiDung="Bài viết sẽ bị xóa vĩnh viễn."
          nut="Xóa"
          dong={() => setHoi(null)}
          dongY={() => {
            const id = hoi.b.id;
            anDi(id);
            chay(async () => {
              const kq = await xoaBai(id).catch(() => ({ loi: "x" }));
              toast.hien(kq.loi ? "Có lỗi xảy ra, vui lòng thử lại." : "Đã xóa bài viết");
            });
          }}
        />
      ) : null}

      <Toast chu={toast.chu} />
    </>
  );
}

function TacGia({ b }: { b: Bai }) {
  return (
    <>
      <AnhTacGia ten={b.tenTacGia} id={b.tacGiaId} anh={b.anhTacGia} co={44} chinhThuc={b.chinhThuc} />
      <div className="flex min-w-0 flex-1 flex-col gap-px">
        <div className="flex items-center gap-[6px]">
          <span className="truncate text-[16px] leading-[21px] font-bold tracking-[-0.2px]">{b.tenTacGia}</span>
          {b.chinhThuc ? <DauXacMinh /> : null}
        </div>
        <span className="text-[14px] leading-[19px]" style={{ color: MAU.chuNhat }}>
          {thoiGianTruoc(b.taoLuc)}
        </span>
      </div>
    </>
  );
}

export function DauXacMinh() {
  return (
    <span className="grid size-[19px] shrink-0 place-items-center rounded-full" style={{ background: MAU.timDam }}>
      <Icon name="check" size={11} color="#fff" strokeWidth={3} />
    </span>
  );
}

export function NhanDuyet({ trangThai }: { trangThai: "pending" | "rejected" | "approved" }) {
  const cho = trangThai === "pending";
  const mau = cho ? MAU.huyHieu : MAU.do;
  return (
    <div className="mb-2 flex items-center gap-[6px] rounded-[10px] px-[10px] py-[7px]" style={{ background: MAU.noi }}>
      <Icon name={cho ? "clock" : "eye-off"} size={13} color={mau} />
      <span className="flex-1 text-[12px] leading-[17px] font-medium" style={{ color: mau }}>
        {cho ? "Đang chờ duyệt — hiện chỉ mình bạn thấy bài viết này" : "Bài viết không được duyệt"}
      </span>
    </div>
  );
}

/** Menu ba chấm, neo ở chỗ bấm (menuAnchor của app). */
function MenuBai({
  b,
  x,
  y,
  laCuaToi,
  daLuu,
  dong,
  chon,
}: {
  b: Bai;
  x: number;
  y: number;
  laCuaToi: boolean;
  daLuu: boolean;
  dong: () => void;
  chon: (v: "luu" | "an" | "baoCao" | "chan" | "xoa") => void;
}) {
  const cao = typeof window === "undefined" ? 800 : window.innerHeight;
  const rong = typeof window === "undefined" ? 400 : window.innerWidth;
  return (
    <div className="fixed inset-0 z-[65]" style={{ background: "rgba(20,24,34,0.30)" }} onClick={dong}>
      <div
        role="menu"
        className="absolute min-w-[190px] overflow-hidden rounded-[16px] border"
        style={{
          top: Math.max(12, Math.min(y + 8, cao - 290)),
          left: Math.max(12, Math.min(x - 180, rong - 202)),
          background: MAU.menu,
          borderColor: MAU.vien,
          boxShadow: "0 10px 20px rgba(0,0,0,0.55)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <Muc chon={chon} dau icon="bookmark" chu={daLuu ? "Bỏ lưu" : "Lưu bài viết"} v="luu" />
        <Muc chon={chon} icon="eye" chu="Ẩn bài viết" v="an" />
        {laCuaToi ? (
          <Muc chon={chon} icon="trash-2" chu="Xóa bài viết" do v="xoa" />
        ) : (
          <>
            <Muc chon={chon} icon="flag" chu="Báo cáo bài viết" do v="baoCao" />
            {!b.chinhThuc && b.tacGiaId ? <Muc chon={chon} icon="user-x" chu="Chặn người dùng" do v="chan" /> : null}
          </>
        )}
      </div>
    </div>
  );
}

/** Một dòng trong menu "…" của bài viết. */
function Muc({ icon, chu, do: laDo, v, dau, chon }: { icon: string; chu: string; do?: boolean; v: "luu" | "an" | "baoCao" | "chan" | "xoa"; dau?: boolean; chon: (v: "luu" | "an" | "baoCao" | "chan" | "xoa") => void }) {
  return (
    <button
      type="button"
      onClick={() => chon(v)}
      className={`flex w-full items-center gap-2 px-[14px] py-[11px] text-left text-[14px] leading-[19px] font-semibold ${dau ? "" : "border-t"}`}
      style={{ borderColor: MAU.vien, color: laDo ? MAU.do : MAU.chu }}
    >
      <Icon name={icon} size={15} color={laDo ? MAU.do : MAU.chuMo} />
      {chu}
    </button>
  );
}
