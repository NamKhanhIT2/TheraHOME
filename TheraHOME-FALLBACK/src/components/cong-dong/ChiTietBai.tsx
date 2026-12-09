/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { anBai, binhLuan as guiBinhLuan, chanNguoi, luuBai, xoaBai } from "@/app/hanh-dong";
import { anBinhLuan, baoCaoBinhLuan, datCamXucBai, datCamXucBinhLuan, suaBai, suaBinhLuan, xoaBinhLuan } from "@/app/(app)/cong-dong/hanh-dong";
import { AnhTacGia } from "./AnhDaiDien";
import { DauXacMinh, NhanDuyet } from "./DanhSachBai";
import { LuoiAnh } from "./LuoiAnh";
import { NutCamXuc } from "./NutCamXuc";
import { TheTienDo } from "./TheTienDo";
import { ThanhQuayLai } from "./ThanhQuayLai";
import { TamBaoCao, XacNhan } from "./HopThoai";
import { CAM_XUC, MAU, loiDeHieu, soGon, thoiGianTruoc, type Bai, type CamXuc } from "./chung";

/* Chi tiết bài + bình luận. Dịch TheraHOME-APP/app/community/[postId].tsx:
 * BackBar có tác giả, thân bài cắt ở 360 ký tự, thanh hành động, "Bình luận",
 * cây bình luận một tầng trả lời (thu gọn), ô soạn ở đáy với thanh emoji,
 * menu bài / menu bình luận (giữ lâu, hoặc chuột phải trên máy tính).
 *
 * Bình luận kèm ảnh cần tải lên Storage nên web chỉ gửi chữ; nút ảnh của ô
 * soạn không vẽ. Bình luận mới hiện sau khi máy chủ làm mới trang (server
 * action có revalidatePath), các thao tác khác lạc quan ngay. (09/12/2026) */

export type BinhLuan = {
  id: string;
  tacGiaId: string | null;
  ten: string;
  anh: string | null;
  noiDung: string;
  anhDinh: string | null;
  taoLuc: string;
  soThich: number;
  demCamXuc: Record<string, number>;
  traLoi: BinhLuan[];
};

const EMOJI = ["😊", "❤️", "👍", "😂", "🎉", "💪"];
const TRANG_BL = 30; // DEFAULT_COMMENTS_PAGE_SIZE

export function ChiTietBai({
  uid,
  bai,
  camXuc,
  daLuu,
  binhLuan,
  camXucBinhLuan,
  den,
}: {
  uid: string;
  bai: Bai;
  camXuc: string | null;
  daLuu: boolean;
  binhLuan: BinhLuan[];
  camXucBinhLuan: Record<string, string>;
  den: string | null;
}) {
  const router = useRouter();
  const [, chay] = useTransition();
  const [dangGui, setDangGui] = useState(false);
  const [cx, setCx] = useState<CamXuc | null>((camXuc as CamXuc) ?? null);
  const [luu, setLuu] = useState(daLuu);
  const [noiDungBai, setNoiDungBai] = useState(bai.noiDung);
  const [moRong, setMoRong] = useState(false);
  const [suaBaiDang, setSuaBaiDang] = useState<string | null>(null);
  const [gioiHan, setGioiHan] = useState(TRANG_BL);
  const [moLuong, setMoLuong] = useState<Set<string>>(new Set());
  const [anBL, setAnBL] = useState<Set<string>>(new Set());
  const [suaBL, setSuaBL] = useState<Record<string, string>>({});
  const [cxBL, setCxBL] = useState<Record<string, CamXuc | null>>({});
  const [chu, setChu] = useState("");
  const [traLoi, setTraLoi] = useState<{ id: string; ten: string } | null>(null);
  const [dangSua, setDangSua] = useState<BinhLuan | null>(null);
  const [emoji, setEmoji] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [menuBai, setMenuBai] = useState<{ x: number; y: number } | null>(null);
  const [menuBL, setMenuBL] = useState<{ bl: BinhLuan; x: number; y: number } | null>(null);
  const [baoCao, setBaoCao] = useState<{ id: string; loai: "post" | "comment" } | null>(null);
  const [hoi, setHoi] = useState<"xoaBai" | "chan" | BinhLuan | null>(null);
  const [sang, setSang] = useState<string | null>(null);
  const oNhap = useRef<HTMLTextAreaElement>(null);

  const laCuaToi = bai.tacGiaId === uid;
  const goc = (camXuc as CamXuc | null) ?? null;
  const soThich = Math.max(0, bai.soThich - (goc ? 1 : 0) + (cx ? 1 : 0));

  const ds = binhLuan
    .filter((c) => !anBL.has(c.id))
    .map((c) => ({ ...c, traLoi: c.traLoi.filter((r) => !anBL.has(r.id)) }));

  // Mở từ thông báo: bung luồng chứa bình luận, cuộn tới và tô sáng 1,8 s.
  useEffect(() => {
    if (!den) return;
    const cha = binhLuan.find((c) => c.id === den || c.traLoi.some((r) => r.id === den));
    if (!cha) return;
    const t0 = setTimeout(() => {
      if (cha.id !== den) setMoLuong((s) => new Set(s).add(cha.id));
    }, 0);
    const t = setTimeout(() => {
      document.getElementById(`bl-${cha.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      setSang(den);
      setTimeout(() => setSang(null), 1800);
    }, 300);
    return () => {
      clearTimeout(t0);
      clearTimeout(t);
    };
    // Chỉ chạy một lần cho mỗi đích.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [den]);

  function doiCamXucBai(c: CamXuc | null) {
    const truoc = cx;
    setCx(c);
    chay(async () => {
      const kq = await datCamXucBai(bai.id, c).catch(() => ({ loi: "x" }));
      if (kq.loi) setCx(truoc);
    });
  }

  function doiLuu() {
    const moi = !luu;
    setLuu(moi);
    chay(async () => {
      const kq = await luuBai(bai.id, moi).catch(() => ({ loi: "x" }));
      if (kq.loi) setLuu(!moi);
    });
  }

  const cxCua = (bl: BinhLuan): CamXuc | null => (bl.id in cxBL ? cxBL[bl.id] : ((camXucBinhLuan[bl.id] as CamXuc) ?? null));

  function doiCamXucBL(bl: BinhLuan, c: CamXuc | null) {
    const truoc = cxCua(bl);
    setCxBL((m) => ({ ...m, [bl.id]: c }));
    chay(async () => {
      const kq = await datCamXucBinhLuan(bl.id, c).catch(() => ({ loi: "x" }));
      if (kq.loi) {
        setCxBL((m) => ({ ...m, [bl.id]: truoc }));
        if (kq.loi === "cho_dong_bo") setLoi("Bình luận vừa gửi đang được đồng bộ, thử lại sau ít phút.");
      }
    });
  }

  function batDauTraLoi(bl: BinhLuan) {
    setMenuBL(null);
    setDangSua(null);
    setTraLoi({ id: bl.id, ten: bl.ten });
    setTimeout(() => oNhap.current?.focus(), 0);
  }

  function batDauSua(bl: BinhLuan) {
    setMenuBL(null);
    setTraLoi(null);
    setDangSua(bl);
    setChu(suaBL[bl.id] ?? bl.noiDung);
    setTimeout(() => oNhap.current?.focus(), 0);
  }

  async function gui() {
    const text = chu.trim();
    if (!text || dangGui) return;
    setLoi(null);
    setDangGui(true);
    try {
      if (dangSua) {
        const kq = await suaBinhLuan(dangSua.id, text);
        if (kq.loi) throw new Error(kq.loi);
        setSuaBL((m) => ({ ...m, [dangSua.id]: text }));
      } else {
        // Trả lời một câu trả lời thì gắn vào bình luận gốc của nó (một tầng như app).
        const cha = traLoi ? (binhLuan.find((c) => c.id === traLoi.id || c.traLoi.some((r) => r.id === traLoi.id))?.id ?? traLoi.id) : null;
        const kq = await guiBinhLuan(bai.id, text, cha);
        if (kq.loi) throw new Error(kq.loi);
        if (cha) setMoLuong((s) => new Set(s).add(cha));
      }
      setChu("");
      setTraLoi(null);
      setDangSua(null);
      setEmoji(false);
    } catch (e) {
      setLoi(e instanceof Error && e.message === "cho_dong_bo" ? "Bình luận vừa gửi đang được đồng bộ, thử lại sau ít phút." : loiDeHieu(e instanceof Error ? e.message : undefined));
    } finally {
      setDangGui(false);
    }
  }

  const hienChu = !moRong && noiDungBai.length > 360 ? `${noiDungBai.slice(0, 360).trimEnd()}…` : noiDungBai;
  const hoSo = bai.chinhThuc ? "/cong-dong/nguoi/official" : bai.tacGiaId ? `/cong-dong/nguoi/${bai.tacGiaId}` : null;
  const tacGia = (
    <>
      <AnhTacGia ten={bai.tenTacGia} id={bai.tacGiaId} anh={bai.anhTacGia} co={34} chinhThuc={bai.chinhThuc} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-[5px]">
          <span className="truncate text-[16px] leading-[23px] font-bold">{bai.tenTacGia}</span>
          {bai.chinhThuc ? <DauXacMinh /> : null}
        </div>
        <div className="text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>{thoiGianTruoc(bai.taoLuc)}</div>
      </div>
    </>
  );

  function veBinhLuan(bl: BinhLuan, long = false): React.ReactNode {
    const c = cxCua(bl);
    const goc = (camXucBinhLuan[bl.id] as CamXuc | undefined) ?? null;
    const tong = Math.max(0, bl.soThich - (goc ? 1 : 0) + (c ? 1 : 0));
    const dem = { ...bl.demCamXuc };
    if (goc) dem[goc] = Math.max(0, (dem[goc] ?? 0) - 1);
    if (c) dem[c] = (dem[c] ?? 0) + 1;
    const mo = moLuong.has(bl.id);
    const noiDung = suaBL[bl.id] ?? bl.noiDung;
    return (
      <div
        key={bl.id}
        id={`bl-${bl.id}`}
        className={`scroll-mt-24 transition-colors ${long ? "mt-3 border-l-2 pl-[10px]" : "mb-4"}`}
        style={{ borderColor: MAU.vien, ...(sang === bl.id ? { background: MAU.noi, borderRadius: 14 } : {}) }}
      >
        <div className="flex items-start gap-[9px]">
          {bl.tacGiaId ? (
            <Link href={`/cong-dong/nguoi/${bl.tacGiaId}`}>
              <AnhTacGia ten={bl.ten} id={bl.tacGiaId} anh={bl.anh} co={long ? 28 : 34} />
            </Link>
          ) : (
            <AnhTacGia ten={bl.ten} anh={bl.anh} co={long ? 28 : 34} />
          )}
          <div className="min-w-0 flex-1">
            <GiuLau onGiu={(x, y) => setMenuBL({ bl, x, y })} className="max-w-full pt-0.5 pr-0.5">
              <div className="flex items-baseline gap-[5px]">
                <span className="shrink truncate text-[14px] leading-[19px] font-bold">{bl.ten}</span>
                <span className="shrink-0 text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>· {thoiGianTruoc(bl.taoLuc)}</span>
              </div>
              {noiDung ? <p className="mt-[3px] text-[16px] leading-[20px] break-words whitespace-pre-line">{noiDung}</p> : null}
              {bl.anhDinh ? <img src={bl.anhDinh} alt="" loading="lazy" className="mt-2 max-h-[260px] rounded-[14px] object-cover" /> : null}
            </GiuLau>
            <div className="mt-[5px] ml-px flex items-center gap-3">
              <button type="button" onClick={() => batDauTraLoi(bl)} className="text-[12px] leading-[17px] font-bold" style={{ color: MAU.chuNhat }}>
                Trả lời
              </button>
              {tong ? <TomTatCamXuc dem={dem} tong={tong} /> : null}
            </div>
          </div>
          <NutCamXuc hienTai={c} doi={(x) => doiCamXucBL(bl, x)} />
        </div>
        {!long && bl.traLoi.length ? (
          <div className="mt-[7px] ml-[43px] flex flex-col gap-1">
            <button type="button" className="self-start text-[12px] leading-[17px] font-semibold" style={{ color: MAU.timDam }} onClick={() => setMoLuong((s) => { const n = new Set(s); if (n.has(bl.id)) n.delete(bl.id); else n.add(bl.id); return n; })}>
              {mo ? "Ẩn câu trả lời" : `Xem ${bl.traLoi.length} câu trả lời`}
            </button>
            {mo ? bl.traLoi.map((r) => veBinhLuan(r, true)) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="troi-cong-dong min-h-dvh pt-[env(safe-area-inset-top)]">
      <div className="mx-auto max-w-[34rem]">
        <ThanhQuayLai
          ve="/cong-dong"
          tieuDe={hoSo ? <Link href={hoSo} className="flex min-w-0 items-center gap-2">{tacGia}</Link> : <div className="flex min-w-0 items-center gap-2">{tacGia}</div>}
          phai={
            <button type="button" aria-label="Tuỳ chọn bài viết" onClick={(e) => setMenuBai({ x: e.clientX, y: e.clientY })} className="-m-2 p-2">
              <Icon name="more-horizontal" size={22} color="#fff" />
            </button>
          }
        />

        <main className="px-5" style={{ paddingBottom: "calc(var(--nav-cao) + 150px)" }} onPointerDown={() => setEmoji(false)}>
          <div className="pt-[10px]">
            {bai.trangThai !== "approved" ? <div className="mt-2"><NhanDuyet trangThai={bai.trangThai} /></div> : null}
            {bai.tieuDe ? <h2 className="mt-[14px] text-[18px] leading-[24px] font-semibold">{bai.tieuDe}</h2> : null}
            {suaBaiDang != null ? (
              <>
                <textarea
                  value={suaBaiDang}
                  onChange={(e) => setSuaBaiDang(e.target.value)}
                  className="mt-3 min-h-[110px] w-full resize-y rounded-[14px] border bg-transparent p-[10px] text-[16px] leading-[22px] outline-none"
                  style={{ borderColor: MAU.vien }}
                  autoFocus
                />
                <div className="mt-2 flex justify-end gap-4 text-[14px]">
                  <button type="button" onClick={() => setSuaBaiDang(null)} style={{ color: MAU.chuNhat }}>Huỷ</button>
                  <button
                    type="button"
                    disabled={!suaBaiDang.trim()}
                    className="font-bold disabled:opacity-50"
                    style={{ color: MAU.timDam }}
                    onClick={() => {
                      const moi = suaBaiDang.trim();
                      const cu = noiDungBai;
                      setNoiDungBai(moi);
                      setSuaBaiDang(null);
                      chay(async () => {
                        const kq = await suaBai(bai.id, moi).catch(() => ({ loi: "x" }));
                        if (kq.loi) {
                          setNoiDungBai(cu);
                          setLoi(loiDeHieu(kq.loi));
                        }
                      });
                    }}
                  >
                    Lưu thay đổi
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-3 text-[16px] leading-[22px] break-words whitespace-pre-line">{hienChu}</p>
                {noiDungBai.length > 360 ? (
                  <button type="button" onClick={() => setMoRong((v) => !v)} className="text-[14px] font-semibold" style={{ color: MAU.timDam }}>
                    {moRong ? "Thu gọn" : "Xem thêm"}
                  </button>
                ) : null}
              </>
            )}
            <LuoiAnh media={bai.media} feed={bai.mediaFeed} poster={bai.poster} />
            {bai.anhChup ? <TheTienDo loai={bai.loai} s={bai.anhChup} /> : null}

            <div className="mt-1 flex items-center justify-between">
              <div className="flex items-center gap-[14px]">
                <NutCamXuc hienTai={cx} nhan={soGon(soThich)} doi={doiCamXucBai} />
                <button type="button" aria-label="Bình luận" onClick={() => oNhap.current?.focus()} className="flex h-11 w-10 items-center">
                  <Icon name="message-circle" size={21} color={MAU.chuMo} strokeWidth={1.9} />
                </button>
              </div>
              <button type="button" aria-label={luu ? "Đã lưu" : "Lưu bài"} aria-pressed={luu} onClick={doiLuu} className="flex h-11 w-11 items-center justify-end">
                <Icon name="bookmark" size={21} color={luu ? MAU.tim : MAU.chuMo} strokeWidth={luu ? 2.4 : 1.9} />
              </button>
            </div>
          </div>

          <div className="mt-1 mb-[10px] border-t pt-[14px] text-[16px] leading-[23px] font-semibold" style={{ borderColor: MAU.vien }}>
            Bình luận
          </div>
          {ds.length ? (
            ds.slice(0, gioiHan).map((c) => veBinhLuan(c))
          ) : (
            <p className="my-7 text-center text-[14px] leading-[19px]" style={{ color: MAU.chuNhat }}>
              Chưa có bình luận. Hãy bắt đầu cuộc trò chuyện.
            </p>
          )}
          {ds.length > gioiHan ? (
            <div className="flex justify-center">
              <button type="button" onClick={() => setGioiHan((v) => v + TRANG_BL)} className="mt-1 rounded-full border px-4 py-[9px] text-[14px] font-semibold" style={{ borderColor: MAU.vien, color: MAU.timDam }}>
                Xem thêm bình luận
              </button>
            </div>
          ) : null}
        </main>
      </div>

      {/* Ô soạn ở đáy. Trên web thanh tab luôn hiện nên ô soạn nằm ngay trên nó. */}
      <div className="fixed inset-x-0 z-[25] mx-auto max-w-[34rem]" style={{ bottom: "calc(var(--nav-cao) + 8px)" }}>
        {traLoi || dangSua ? (
          <div className="flex items-center justify-between px-5 py-[7px]" style={{ background: "#1a1626" }}>
            <span className="text-[14px] font-semibold" style={{ color: MAU.tim }}>
              {dangSua ? "Đang chỉnh sửa bình luận" : `Đang trả lời ${traLoi!.ten}`}
            </span>
            <button type="button" aria-label="Huỷ" onClick={() => { setTraLoi(null); setDangSua(null); setChu(""); }}>
              <Icon name="x" size={16} color={MAU.tim} />
            </button>
          </div>
        ) : null}
        {emoji ? (
          <div className="flex justify-around border-t py-[9px]" style={{ background: MAU.menu, borderColor: MAU.vien }}>
            {EMOJI.map((e) => (
              <button key={e} type="button" className="text-[24px]" onClick={() => { setChu((v) => v + e); oNhap.current?.focus(); }}>
                {e}
              </button>
            ))}
          </div>
        ) : null}
        {loi ? <p className="px-5 pt-1 text-[12px] font-medium" style={{ color: MAU.do, background: MAU.bauTroi }}>{loi}</p> : null}
        <div className="flex items-end gap-1 rounded-b-none border-t px-3 py-2" style={{ background: MAU.bauTroi, borderColor: MAU.vien }}>
          <textarea
            ref={oNhap}
            value={chu}
            onChange={(e) => setChu(e.target.value)}
            onFocus={() => setEmoji(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void gui();
              }
            }}
            rows={1}
            maxLength={2000}
            aria-label="Nhập bình luận"
            placeholder={dangSua ? "Sửa bình luận..." : traLoi ? `Trả lời ${traLoi.ten}...` : "Bình luận..."}
            className="max-h-[104px] min-h-10 flex-1 resize-none rounded-full border px-[13px] py-[9px] text-[14px] leading-5 outline-none placeholder:text-[rgba(255,255,255,0.55)] [field-sizing:content]"
            style={{ background: MAU.noi, borderColor: MAU.vien }}
          />
          <button type="button" aria-label="Chọn emoji" onClick={() => setEmoji((v) => !v)} className="grid size-10 place-items-center">
            <Icon name="smile" size={25} color={MAU.timDam} />
          </button>
          <button
            type="button"
            aria-label={dangSua ? "Lưu bình luận" : "Gửi bình luận"}
            disabled={!chu.trim() || dangGui}
            onClick={() => void gui()}
            className="grid size-10 place-items-center rounded-full disabled:opacity-45"
            style={{ background: MAU.timDam }}
          >
            {dangGui ? <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="send" size={16} color="#fff" />}
          </button>
        </div>
      </div>

      {menuBai ? (
        <Phu dong={() => setMenuBai(null)}>
          <div
            className="absolute w-[220px] rounded-[20px] border p-[6px]"
            style={{ top: Math.min(Math.max(88, menuBai.y - 8), window.innerHeight - 280), left: Math.max(12, Math.min(menuBai.x - 190, window.innerWidth - 232)), background: MAU.menu, borderColor: MAU.vien, boxShadow: "0 10px 20px rgba(0,0,0,0.55)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <MucMenu icon="bookmark" chu={luu ? "Bỏ lưu" : "Lưu bài viết"} bam={() => { setMenuBai(null); doiLuu(); }} />
            {!laCuaToi ? (
              <>
                <MucMenu icon="eye" chu="Ẩn bài viết" bam={() => { setMenuBai(null); chay(async () => { const kq = await anBai(bai.id).catch(() => ({ loi: "x" })); if (kq.loi) setLoi(loiDeHieu()); else router.back(); }); }} />
                <MucMenu icon="flag" chu="Báo cáo bài viết" do bam={() => { setMenuBai(null); setBaoCao({ id: bai.id, loai: "post" }); }} />
                {bai.tacGiaId && !bai.chinhThuc ? <MucMenu icon="user-x" chu="Chặn người dùng" do bam={() => { setMenuBai(null); setHoi("chan"); }} /> : null}
              </>
            ) : (
              <>
                <MucMenu icon="pencil" chu="Chỉnh sửa bài viết" bam={() => { setMenuBai(null); setSuaBaiDang(noiDungBai); }} />
                <MucMenu icon="trash-2" chu="Xóa bài viết" do bam={() => { setMenuBai(null); setHoi("xoaBai"); }} />
              </>
            )}
          </div>
        </Phu>
      ) : null}

      {menuBL ? (
        <Phu dong={() => setMenuBL(null)}>
          <div
            className="absolute w-[292px] rounded-[20px] border p-3"
            style={{ top: Math.min(Math.max(88, menuBL.y - 52), window.innerHeight - 360), left: Math.max(12, Math.min(menuBL.x - 220, window.innerWidth - 304)), background: MAU.menu, borderColor: MAU.vien, boxShadow: "0 10px 20px rgba(0,0,0,0.55)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Thanh cảm xúc nổi phía trên menu (commentReactionBar top -48). */}
            <div className="absolute -top-[60px] left-3 flex gap-2 rounded-full border px-3 py-[9px]" style={{ background: MAU.menu, borderColor: MAU.vien }}>
              {CAM_XUC.map((c) => (
                <button key={c.khoa} type="button" aria-label={c.nhan} className="grid size-10 place-items-center text-[30px] leading-none" onClick={() => { doiCamXucBL(menuBL.bl, c.khoa); setMenuBL(null); }}>
                  {c.emoji}
                </button>
              ))}
            </div>
            <div className="mb-2 line-clamp-3 rounded-[14px] p-3 text-[14px] leading-[19px]" style={{ background: MAU.noi }}>
              {(suaBL[menuBL.bl.id] ?? menuBL.bl.noiDung) || "Ảnh"}
            </div>
            {menuBL.bl.tacGiaId === uid ? (
              <>
                <MucMenu icon="copy" chu="Sao chép" bam={() => { void navigator.clipboard?.writeText(suaBL[menuBL.bl.id] ?? menuBL.bl.noiDung); setMenuBL(null); }} />
                <MucMenu icon="pencil" chu="Chỉnh sửa" bam={() => batDauSua(menuBL.bl)} />
                <MucMenu icon="trash-2" chu="Xóa bình luận" do bam={() => { setHoi(menuBL.bl); setMenuBL(null); }} />
              </>
            ) : (
              <>
                <MucMenu icon="message-circle" chu="Trả lời" bam={() => batDauTraLoi(menuBL.bl)} />
                <MucMenu icon="copy" chu="Sao chép" bam={() => { void navigator.clipboard?.writeText(menuBL.bl.noiDung); setMenuBL(null); }} />
                <MucMenu
                  icon="eye"
                  chu="Ẩn"
                  bam={() => {
                    const id = menuBL.bl.id;
                    setMenuBL(null);
                    setAnBL((s) => new Set(s).add(id));
                    chay(async () => {
                      const kq = await anBinhLuan(id).catch(() => ({ loi: "x" }));
                      if (kq.loi) {
                        setAnBL((s) => { const n = new Set(s); n.delete(id); return n; });
                        setLoi(kq.loi === "cho_dong_bo" ? "Bình luận vừa gửi đang được đồng bộ, thử lại sau ít phút." : loiDeHieu());
                      }
                    });
                  }}
                />
                <MucMenu icon="flag" chu="Báo cáo bình luận" do bam={() => { setBaoCao({ id: menuBL.bl.id, loai: "comment" }); setMenuBL(null); }} />
              </>
            )}
          </div>
        </Phu>
      ) : null}

      {baoCao ? (
        <TamBaoCao
          tieuDe={baoCao.loai === "post" ? "Báo cáo bài viết" : "Báo cáo bình luận"}
          dong={() => setBaoCao(null)}
          chon={(lyDo) => {
            const muc = baoCao;
            setBaoCao(null);
            chay(async () => {
              // Bài: báo cáo + ẩn như bảng tin. Bình luận: chỉ báo cáo (như app).
              const kq = await (muc.loai === "post" ? anBai(muc.id, lyDo) : baoCaoBinhLuan(muc.id, lyDo)).catch(() => ({ loi: "x" }));
              setLoi(kq.loi ? (kq.loi === "cho_dong_bo" ? "Bình luận vừa gửi đang được đồng bộ, thử lại sau ít phút." : loiDeHieu()) : "Đã ghi nhận báo cáo, cảm ơn bạn");
            });
          }}
        />
      ) : null}

      {hoi === "xoaBai" ? (
        <XacNhan
          tieuDe="Xóa bài viết"
          noiDung="Bài viết sẽ bị xóa vĩnh viễn."
          nut="Xóa"
          dong={() => setHoi(null)}
          dongY={() => chay(async () => { const kq = await xoaBai(bai.id).catch(() => ({ loi: "x" })); if (kq.loi) setLoi(loiDeHieu()); else router.push("/cong-dong"); })}
        />
      ) : hoi === "chan" ? (
        <XacNhan
          tieuDe="Chặn người dùng?"
          noiDung={`Bạn sẽ không còn thấy bài viết của ${bai.tenTacGia}.`}
          nut="Chặn người dùng"
          dong={() => setHoi(null)}
          dongY={() => chay(async () => { const kq = await chanNguoi(bai.tacGiaId!).catch(() => ({ loi: "x" })); if (kq.loi) setLoi(loiDeHieu()); else router.push("/cong-dong"); })}
        />
      ) : hoi ? (
        <XacNhan
          tieuDe="Xóa bình luận?"
          noiDung="Bình luận này sẽ bị xóa vĩnh viễn."
          nut="Xóa"
          dong={() => setHoi(null)}
          dongY={() => {
            const id = hoi.id;
            setAnBL((s) => new Set(s).add(id));
            chay(async () => {
              const kq = await xoaBinhLuan(id).catch(() => ({ loi: "x" }));
              if (kq.loi) {
                setAnBL((s) => { const n = new Set(s); n.delete(id); return n; });
                setLoi(kq.loi === "cho_dong_bo" ? "Bình luận vừa gửi đang được đồng bộ, thử lại sau ít phút." : loiDeHieu());
              }
            });
          }}
        />
      ) : null}
    </div>
  );
}

/** = ReactionSummary: tối đa 2 emoji nhiều nhất + tổng. */
function TomTatCamXuc({ dem, tong }: { dem: Record<string, number>; tong: number }) {
  const top = CAM_XUC.filter((c) => (dem[c.khoa] ?? 0) > 0)
    .sort((a, b) => (dem[b.khoa] ?? 0) - (dem[a.khoa] ?? 0))
    .slice(0, 2);
  return (
    <span className="flex items-center gap-px" aria-label={`${tong} cảm xúc`}>
      {top.map((c) => (
        <span key={c.khoa} className="text-[14px]">{c.emoji}</span>
      ))}
      <span className="text-[12px] leading-[17px] font-medium" style={{ color: MAU.chuNhat }}>{tong}</span>
    </span>
  );
}

function Phu({ dong, children }: { dong: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[65]" style={{ background: "rgba(10,20,36,0.48)" }} onClick={dong}>
      {children}
    </div>
  );
}

function MucMenu({ icon, chu, bam, do: laDo }: { icon: string; chu: string; bam: () => void; do?: boolean }) {
  return (
    <button type="button" onClick={bam} className="flex w-full items-center gap-3 px-[9px] py-[13px] text-left text-[16px] leading-[23px]" style={{ color: laDo ? MAU.do : MAU.chu }}>
      <Icon name={icon} size={18} color={laDo ? MAU.do : MAU.chuMo} />
      {chu}
    </button>
  );
}

/** Giữ 400 ms (cảm ứng) hoặc chuột phải → mở menu bình luận. */
function GiuLau({ onGiu, className, children }: { onGiu: (x: number, y: number) => void; className?: string; children: React.ReactNode }) {
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dau = useRef({ x: 0, y: 0 });
  const huy = () => {
    if (hen.current) clearTimeout(hen.current);
    hen.current = null;
  };
  return (
    <div
      className={`select-none ${className ?? ""}`}
      style={{ WebkitTouchCallout: "none" }}
      onContextMenu={(e) => {
        e.preventDefault();
        huy();
        onGiu(e.clientX, e.clientY);
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse") return;
        const x = e.clientX, y = e.clientY;
        dau.current = { x, y };
        huy();
        hen.current = setTimeout(() => onGiu(x, y), 400);
      }}
      onPointerUp={huy}
      onPointerMove={(e) => {
        // Rung tay vài px vẫn tính là giữ; kéo hẳn (cuộn) thì huỷ.
        if (Math.abs(e.clientX - dau.current.x) + Math.abs(e.clientY - dau.current.y) > 10) huy();
      }}
      onPointerCancel={huy}
    >
      {children}
    </div>
  );
}
