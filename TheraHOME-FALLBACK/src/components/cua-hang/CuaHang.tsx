"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/Icon";
import { ChuMoRong } from "./ChuMoRong";
import { FormDatHang } from "./FormDatHang";
import { GioHang } from "./GioHang";
import { PopupChienDich } from "./PopupChienDich";
import { MAU, anhKem, dinhDangGia, giaMon, type ChienDich, type MonHang, type ThiTruong, type TrangSanPham } from "./gia";
import s from "./cua-hang.module.css";

/* Màn Cửa hàng = TheraHOME-APP/app/(tabs)/store.tsx.
 * Pager ngang chỉ chở ẢNH; khung chữ bên dưới cố định, chỉ chữ bên trong mờ
 * đi rồi đổi khi vuốt (COPY_FADE 2.6: mờ hẳn đúng lúc qua nửa đường, lúc chữ
 * được thay). Nút giỏ hàng góc phải, popup chiến dịch mở mỗi lần vào tab khi
 * có chiến dịch đang chạy. (09/12/2026) */

const COPY_FADE = 2.6;
/** Khoá lưu giỏ — trùng tên khoá AsyncStorage của app (src/store/useStoreCart.ts). */
const KHOA_GIO = "therahome-store-cart";

/** Báo cho màn này biết giỏ vừa đổi (sự kiện `storage` chỉ bắn ở tab KHÁC). */
const SU_KIEN_GIO = "th-gio-doi";

function ngheGio(bao: () => void) {
  window.addEventListener("storage", bao);
  window.addEventListener(SU_KIEN_GIO, bao);
  return () => {
    window.removeEventListener("storage", bao);
    window.removeEventListener(SU_KIEN_GIO, bao);
  };
}

function docGio(chuoi: string): string[] {
  try {
    const raw = JSON.parse(chuoi || "null");
    const ids = raw?.state?.productIds ?? raw?.productIds;
    return Array.isArray(ids) ? ids.filter((x: unknown): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function AnhMon({ mon, dau }: { mon: MonHang; dau: boolean }) {
  const kem = anhKem(mon);
  const src = mon.anh ?? kem;
  if (!src) {
    return (
      <div className={`${s.anh} flex items-center justify-center`}>
        <Icon name="shopping-bag" size={34} color={MAU.textFaint} />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={mon.ten} loading={dau ? "eager" : "lazy"} decoding="async" className={s.anh} />;
}

function ThongDiep({ tieuDe, noiDung, nut }: { tieuDe: string; noiDung: string; nut?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-[32px]">
      <h2 className="text-center text-[18px] font-semibold leading-[24px]" style={{ color: MAU.panelText }}>{tieuDe}</h2>
      <p className="mt-[8px] text-center text-[14px] leading-[19px]" style={{ color: MAU.panelMuted }}>{noiDung}</p>
      {nut}
    </div>
  );
}

export function CuaHang({ thiTruong, trang, chienDich, loi, tenBanDau, soDienThoaiBanDau }: {
  thiTruong: ThiTruong;
  trang: TrangSanPham[];
  chienDich: ChienDich | null;
  loi: boolean;
  tenBanDau: string;
  soDienThoaiBanDau: string;
}) {
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const pagerRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const chuRef = useRef<HTMLDivElement>(null);
  const cuonRef = useRef<HTMLDivElement>(null);

  // Giỏ đọc từ localStorage; lúc render ở server coi như rỗng.
  const gioChuoi = useSyncExternalStore(ngheGio, () => localStorage.getItem(KHOA_GIO) ?? "", () => "");
  const gio = useMemo(() => docGio(gioChuoi), [gioChuoi]);
  const [gioMo, setGioMo] = useState(false);
  const [monDat, setMonDat] = useState<MonHang | null>(null);
  // Popup chiến dịch mở MỖI lần vào tab khi có chiến dịch (chủ app, 08/12/2026);
  // `cdChon` = món catalog có tag "Quà Tết" vừa bấm, để ô quà của nó được chọn sẵn.
  const [cdMo, setCdMo] = useState(!!chienDich);
  const [cdChon, setCdChon] = useState<string | null>(null);

  const luuGio = useCallback((ids: string[]) => {
    try {
      localStorage.setItem(KHOA_GIO, JSON.stringify({ state: { productIds: ids }, version: 0 }));
    } catch {}
    window.dispatchEvent(new Event(SU_KIEN_GIO));
  }, []);

  // Vị trí pager vừa lo độ mờ vừa lo lúc đổi chữ, nên chữ luôn mờ nhất đúng lúc nó đổi.
  const khiCuon = useCallback(() => {
    const el = pagerRef.current;
    if (!el || !el.clientWidth) return;
    const trangSo = el.scrollLeft / el.clientWidth;
    const mo = String(Math.max(0, 1 - Math.abs(trangSo - Math.round(trangSo)) * COPY_FADE));
    if (tagRef.current) tagRef.current.style.opacity = mo;
    if (chuRef.current) chuRef.current.style.opacity = mo;
    const tiep = Math.max(0, Math.min(trang.length - 1, Math.round(trangSo)));
    if (tiep !== indexRef.current) {
      indexRef.current = tiep;
      setIndex(tiep);
    }
  }, [trang.length]);

  // Vuốt sang món khác thì chữ đổi trong cùng khung cuộn: đưa về đầu tên món.
  useEffect(() => {
    cuonRef.current?.scrollTo({ top: 0 });
  }, [index]);

  // Esc đóng lớp trên cùng (web không có nút Back của Android).
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (monDat) setMonDat(null);
      else if (gioMo) setGioMo(false);
      else if (cdMo) setCdMo(false);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [monDat, gioMo, cdMo]);

  const theoId = new Map(trang.map((p) => [p.mon.id, p.mon]));
  const monGio = gio.flatMap((id) => {
    const m = theoId.get(id);
    return m ? [m] : [];
  });

  const hienTai = trang[index] ?? null;
  const mon = hienTai?.mon ?? null;
  const gia = mon ? giaMon(mon) : null;
  const giaHien = gia ? dinhDangGia(gia.sauGiam, thiTruong) : mon?.giaChu ?? "";
  const tietKiem = gia && gia.tietKiem > 0 ? dinhDangGia(gia.tietKiem, thiTruong) : "";
  const coChienDich = !!(chienDich && mon && chienDich.muc.some((e) => e.itemId === mon.id));

  return (
    <main className={s.goc}>
      <div className={s.troi} aria-hidden />
      <div className="an-toan-tren relative flex min-h-0 flex-1 flex-col">
        <div className="relative z-[2] mx-auto flex w-full max-w-[600px] items-center justify-between px-[20px] pb-[2px] pt-[6px]">
          <div className="flex min-h-[49px] flex-col items-start justify-center">
            {/* Không có tiêu đề "SẢN PHẨM": thanh tab đã nói đây là tab nào. Phần trăm
                thành viên luôn có; cạnh nó, trên món chiến dịch phủ, là tag "Quà Tết" —
                một nút mở popup ở đúng quà của món này. */}
            <div ref={tagRef} className="flex items-center gap-[6px]">
              {mon && mon.giamPhanTram > 0 ? (
                <span className="flex h-[26px] items-center justify-center rounded-[13px] px-[10px] text-[12px] font-bold tabular-nums" style={{ background: MAU.panel, color: "#FFFFFF" }}>
                  −{mon.giamPhanTram}%
                </span>
              ) : null}
              {coChienDich && chienDich && mon ? (
                <button
                  type="button"
                  aria-label={chienDich.tieuDe}
                  onClick={() => {
                    setCdChon(mon.id);
                    setCdMo(true);
                  }}
                  className={`flex h-[26px] items-center justify-center gap-[4px] rounded-[13px] px-[10px] ${s.bam}`}
                  style={{ background: MAU.campaignRed }}
                >
                  <Icon name="gift" size={13} color="#FFFFFF" strokeWidth={2.4} />
                  <span className="text-[12px] font-bold tabular-nums" style={{ color: "#FFFFFF" }}>{chienDich.nhanGia}</span>
                  <Icon name="chevron-right" size={13} color="#FFFFFF" strokeWidth={2.6} />
                </button>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            aria-label="Giỏ hàng"
            onClick={() => setGioMo(true)}
            className={`relative flex h-[44px] w-[44px] items-center justify-center rounded-full ${s.bam}`}
            style={{ background: MAU.chip, boxShadow: "0 4px 10px rgba(43,47,69,0.14)" }}
          >
            <Icon name="shopping-cart" size={20} color={MAU.text} strokeWidth={2} />
            {monGio.length > 0 ? (
              <span className="absolute right-[2px] top-[2px] flex h-[17px] min-w-[17px] items-center justify-center rounded-[9px] px-[4px] text-[10px] font-bold" style={{ background: MAU.action, color: "#FFFFFF" }}>
                {Math.min(monGio.length, 99)}
              </span>
            ) : null}
          </button>
        </div>

        {loi ? (
          <ThongDiep
            tieuDe="Chưa thể tải dữ liệu"
            noiDung="Vui lòng kiểm tra kết nối mạng rồi thử lại."
            nut={
              <button type="button" onClick={() => location.reload()} className="mt-[18px] min-h-[48px] min-w-[180px] rounded-[12px] px-[20px] text-[16px] font-semibold" style={{ background: "#007FD9", color: "#FFFFFF" }}>
                Thử lại
              </button>
            }
          />
        ) : trang.length === 0 ? (
          <ThongDiep tieuDe="Chưa có sản phẩm" noiDung="Danh mục sản phẩm hiện chưa có dữ liệu để hiển thị." />
        ) : (
          <>
            {/* Chỉ sản phẩm di chuyển. */}
            <div ref={pagerRef} onScroll={khiCuon} className={s.pager}>
              {trang.map((p, i) => (
                <div key={p.mon.id} className={s.trang}>
                  <AnhMon mon={p.mon} dau={i === 0} />
                </div>
              ))}
            </div>

            {/* Chấm trang. Trên web bấm được để sang món (máy tính không vuốt được). */}
            <div className="flex h-[34px] items-center justify-center gap-[7px]">
              {trang.map((p, i) => (
                <button
                  key={p.mon.id}
                  type="button"
                  aria-label={p.mon.ten}
                  aria-current={i === index}
                  onClick={() => pagerRef.current?.scrollTo({ left: i * pagerRef.current.clientWidth, behavior: "smooth" })}
                  className="rounded-full"
                  style={{
                    width: i === index ? 9 : 7,
                    height: i === index ? 9 : 7,
                    background: i === index ? MAU.dotActive : MAU.dot,
                  }}
                />
              ))}
            </div>

            <section
              className="flex min-h-0 flex-1 flex-col rounded-t-[30px] pt-[22px]"
              style={{ background: MAU.panel, paddingBottom: "calc(var(--nav-cao) + 14px)" }}
            >
              <div className="mx-auto flex min-h-0 w-full max-w-[600px] flex-1 flex-col px-[24px]">
                {/* Khung cố định, chữ bên trong cuộn chứ không đẩy nút xuống dưới thanh tab. */}
                <div ref={cuonRef} className={s.cuonChu}>
                  <div ref={chuRef} className="pb-[20px]">
                    <h1 className="line-clamp-2 text-[25px] font-bold leading-[30px]" style={{ color: MAU.panelText }}>{mon?.ten ?? ""}</h1>
                    <p className="mt-[2px] truncate text-[15px]" style={{ color: MAU.panelMuted }}>{hienTai?.tenDanhMuc ?? ""}</p>
                    <div className="mt-[10px] flex flex-wrap items-baseline gap-[10px]">
                      <span className="text-[26px] font-bold leading-[31px]" style={{ color: MAU.panelText }}>{giaHien}</span>
                      {tietKiem ? <span className="text-[15px] line-through" style={{ color: MAU.panelFaint }}>{mon?.giaChu}</span> : null}
                    </div>

                    {mon?.moTa ? (
                      <div className="mt-[14px]">
                        <ChuMoRong key={mon.id} chu={mon.moTa} soDong={2} mauNut={MAU.panelAccent} className="text-left text-[15px] leading-[22px]" style={{ color: MAU.panelMuted }} />
                      </div>
                    ) : null}

                    {tietKiem ? (
                      <div className="mt-[10px] flex items-center gap-[6px]">
                        <Icon name="sparkles" size={14} color={MAU.panelAccent} />
                        <span className="text-[13px] font-semibold" style={{ color: MAU.panelAccent }}>Tiết kiệm {tietKiem}</span>
                      </div>
                    ) : null}

                    {mon && mon.giamPhanTram > 0 ? (
                      <div className="mt-[18px] flex items-center gap-[12px] rounded-[18px] p-[14px]" style={{ background: MAU.panelTrack }}>
                        <div className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full" style={{ background: MAU.panelAction }}>
                          <Icon name="crown" size={15} color="#FFFFFF" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold tracking-[0.6px]" style={{ color: MAU.panelAccent }}>ĐẶC QUYỀN TRONG APP</p>
                          <p className="mt-[2px] text-[15px] font-bold" style={{ color: MAU.panelText }}>Ưu đãi thành viên giảm {mon.giamPhanTram}%</p>
                          <p className="mt-[2px] text-[13px] leading-[18px]" style={{ color: MAU.panelMuted }}>Áp dụng cho khách hàng đã là thành viên của TheraHOME</p>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!mon) return;
                    if (!gio.includes(mon.id)) luuGio([...gio, mon.id]);
                    setMonDat(mon);
                  }}
                  className={`mt-auto flex h-[56px] w-full shrink-0 items-center justify-center rounded-[28px] text-[17px] font-bold ${s.bam}`}
                  style={{ background: MAU.panelAction, color: "#FFFFFF" }}
                >
                  Mua ngay
                </button>
              </div>
            </section>
          </>
        )}
      </div>

      {gioMo ? (
        <GioHang
          mon={monGio}
          thiTruong={thiTruong}
          dong={() => setGioMo(false)}
          xoa={(id) => luuGio(gio.filter((x) => x !== id))}
          xoaHet={() => luuGio([])}
          datHang={(m) => {
            setGioMo(false);
            setMonDat(m);
          }}
        />
      ) : null}

      {chienDich && cdMo && !monDat && !gioMo ? (
        <PopupChienDich
          chienDich={chienDich}
          thiTruong={thiTruong}
          monChon={cdChon}
          dong={() => {
            setCdMo(false);
            setCdChon(null);
          }}
          datHang={(m) => {
            setCdMo(false);
            setCdChon(null);
            setMonDat(m);
          }}
        />
      ) : null}

      {monDat ? (
        <FormDatHang
          key={monDat.id}
          mon={monDat}
          thiTruong={thiTruong}
          tenBanDau={tenBanDau}
          soDienThoaiBanDau={soDienThoaiBanDau}
          dong={() => setMonDat(null)}
        />
      ) : null}
    </main>
  );
}
