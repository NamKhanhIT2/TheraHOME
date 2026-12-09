"use client";

import { Icon } from "@/components/Icon";
import { MAU, dinhDangGia, giaMon, type MonHang, type ThiTruong } from "./gia";
import s from "./cua-hang.module.css";

/** Sheet giỏ hàng = StoreCartModal (TheraHOME-APP/src/components/store/StoreCartModal.tsx).
 * Giỏ chỉ là danh sách món đã lưu trên máy này (localStorage, như AsyncStorage của app). (09/12/2026) */
export function GioHang({ mon, thiTruong, dong, xoa, xoaHet, datHang }: {
  mon: MonHang[];
  thiTruong: ThiTruong;
  dong: () => void;
  xoa: (id: string) => void;
  xoaHet: () => void;
  datHang: (m: MonHang) => void;
}) {
  return (
    <div className={`fixed inset-0 z-50 flex flex-col justify-end ${s.man}`} role="dialog" aria-modal="true" aria-label="Giỏ hàng">
      <button type="button" aria-label="Đóng" onClick={dong} className="absolute inset-0" style={{ background: MAU.overlayScrim }} />
      <div
        className={`relative mx-auto flex w-full max-w-[600px] flex-col overflow-hidden rounded-t-[28px] border ${s.sheet}`}
        style={{
          maxHeight: "78svh",
          paddingBottom: "max(env(safe-area-inset-bottom), 18px)",
          background: MAU.gSurfaceNav,
          borderColor: MAU.gHairlineNav,
          boxShadow: "0 -8px 24px rgba(0,0,0,0.42)",
        }}
      >
        <div className="mx-auto mt-[10px] h-[4px] w-[42px] rounded-[2px]" style={{ background: MAU.gHairlineNav }} />
        <div className="flex items-center px-[20px] py-[14px]">
          <div className="flex-1">
            <h2 className="text-[23px] font-bold leading-[29px] tracking-[-0.35px]" style={{ color: MAU.gText }}>Giỏ hàng</h2>
            {mon.length > 0 ? (
              <p className="mt-[2px] text-[13px] leading-[18px]" style={{ color: MAU.gMuted }}>Đã lưu {mon.length} sản phẩm</p>
            ) : null}
          </div>
          <button type="button" aria-label="Đóng" onClick={dong} className={`flex h-[38px] w-[38px] items-center justify-center rounded-full ${s.bam}`} style={{ background: MAU.gSurfaceNavActive }}>
            <Icon name="x" size={20} color={MAU.gSoft} />
          </button>
        </div>

        {mon.length === 0 ? (
          <div className="flex flex-col items-center px-[24px] pb-[42px] pt-[30px]">
            <div className="flex h-[64px] w-[64px] items-center justify-center rounded-[22px]" style={{ background: MAU.gSurfaceNavActive }}>
              <Icon name="shopping-cart" size={30} color={MAU.gAccent} />
            </div>
            <p className="mt-[15px] text-center text-[15px] leading-[21px]" style={{ color: MAU.gMuted }}>Chưa có sản phẩm nào được lưu.</p>
          </div>
        ) : (
          <>
            <div className="flex min-h-0 shrink flex-col gap-[10px] overflow-y-auto px-[20px] pb-[10px]">
              {mon.map((m) => {
                const g = giaMon(m);
                return (
                  <div key={m.id} className="rounded-[18px] border p-[13px]" style={{ borderColor: MAU.gHairlineNav, background: MAU.gSurfaceNavActive }}>
                    <p className="line-clamp-2 text-[16px] font-bold leading-[21px]" style={{ color: MAU.gText }}>{m.ten}</p>
                    <div className="mt-[5px] flex items-baseline gap-[8px]">
                      <span className="text-[12px] leading-[16px] line-through" style={{ color: MAU.gFaint }}>{m.giaChu}</span>
                      <span className="text-[17px] font-extrabold leading-[21px]" style={{ color: MAU.gAccent }}>{g ? dinhDangGia(g.sauGiam, thiTruong) : m.giaChu}</span>
                    </div>
                    <div className="mt-[11px] flex items-center justify-end gap-[9px]">
                      <button type="button" aria-label="Xóa sản phẩm" onClick={() => xoa(m.id)} className={`flex h-[40px] w-[40px] items-center justify-center rounded-[13px] ${s.bam}`} style={{ background: MAU.gSurfaceNav }}>
                        <Icon name="trash-2" size={18} color={MAU.gMuted} />
                      </button>
                      <button type="button" onClick={() => datHang(m)} className={`flex min-h-[40px] min-w-[112px] items-center justify-center rounded-[13px] px-[16px] text-[13px] font-bold leading-[18px] ${s.bam}`} style={{ background: MAU.gTick, color: MAU.gText }}>
                        Đặt hàng
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={xoaHet} className="mx-auto flex min-h-[42px] items-center justify-center px-[18px] text-[13px] font-semibold leading-[18px]" style={{ color: MAU.gMuted }}>
              Xóa toàn bộ giỏ hàng
            </button>
          </>
        )}
      </div>
    </div>
  );
}
