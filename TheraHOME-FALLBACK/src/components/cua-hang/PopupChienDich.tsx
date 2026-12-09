"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { MAU, dinhDangGia, giaMon, idMonChienDich, type ChienDich, type MonHang, type ThiTruong } from "./gia";
import s from "./cua-hang.module.css";

/** Popup chiến dịch (Quà Tết) = StoreCampaignPopup
 * (TheraHOME-APP/src/components/store/StoreCampaignPopup.tsx).
 * Ô là lựa chọn, không phải link; nút dưới cùng đặt món đang chọn — đường DUY NHẤT
 * tới giá chiến dịch. Chữ, giá, hạn đều từ dòng store_campaigns. (09/12/2026) */
export function PopupChienDich({ chienDich, thiTruong, monChon, dong, datHang }: {
  chienDich: ChienDich;
  thiTruong: ThiTruong;
  /** id món catalog có tag "Quà Tết" vừa bấm; null = món chiến dịch xếp đầu. */
  monChon: string | null;
  dong: () => void;
  datHang: (m: MonHang) => void;
}) {
  const theoId = new Map(chienDich.sanPham.map((m) => [m.id, m]));
  // Chỉ giữ ô mà chiến dịch thật sự định giá dưới giá niêm yết.
  const o = chienDich.muc.flatMap((e) => {
    const mon = theoId.get(idMonChienDich(chienDich.id, e.itemId));
    const gia = mon ? giaMon(mon) : null;
    return mon && gia?.nhanChienDich ? [{ e, mon, gia }] : [];
  });
  // Popup được mount lại mỗi lần mở nên lựa chọn ban đầu chọn lại mỗi lần (như app).
  const [chon, setChon] = useState<string | null>(monChon ? idMonChienDich(chienDich.id, monChon) : null);
  if (o.length === 0) return null;
  const dangChon = o.find((x) => x.mon.id === chon) ?? o[0];

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-[20px] ${s.man}`} role="dialog" aria-modal="true" aria-label={chienDich.tieuDe}>
      <button type="button" aria-label="Đóng" onClick={dong} className="absolute inset-0" style={{ background: MAU.campaignScrim }} />
      <div className={`relative overflow-hidden rounded-[28px] ${s.the} ${s.popup}`} style={{ background: MAU.panel }}>
        <div className={`relative ${s.anhChienDich}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={chienDich.anh ?? "/cua-hang/campaign-tet-2027.webp"} alt="" className="absolute inset-0 h-full w-full object-cover" />
          {/* Ảnh chìm vào thẻ thay vì dừng ở một đường kẻ, để tiêu đề bắt đầu trên ảnh. */}
          <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, rgba(12,19,26,0) 50%, ${MAU.panel} 100%)` }} />
          {chienDich.eyebrow ? (
            <div className="absolute left-[14px] top-[14px] flex h-[26px] items-center rounded-[13px] px-[11px]" style={{ background: MAU.campaignChip }}>
              <span className="text-[11px] font-bold tracking-[1.1px]" style={{ color: MAU.campaignGold }}>{chienDich.eyebrow}</span>
            </div>
          ) : null}
          <button type="button" aria-label="Đóng" onClick={dong} className={`absolute right-[12px] top-[12px] flex h-[36px] w-[36px] items-center justify-center rounded-full ${s.bam}`} style={{ background: MAU.campaignChip }}>
            <Icon name="x" size={18} color={MAU.panelText} strokeWidth={2.4} />
          </button>
        </div>

        <div className="relative -mt-[26px] px-[20px] pb-[20px]">
          <h2 className="line-clamp-2 text-[26px] font-bold leading-[31px]" style={{ color: MAU.panelText }}>{chienDich.tieuDe}</h2>
          {chienDich.noiDung ? (
            <p className="mt-[6px] line-clamp-3 text-[15px] leading-[21px]" style={{ color: MAU.panelMuted }}>{chienDich.noiDung}</p>
          ) : null}

          <div className="mt-[18px] flex gap-[10px] pt-[4px]" role="radiogroup">
            {o.map(({ e, mon, gia }) => {
              const la = mon.id === dangChon.mon.id;
              return (
                <button
                  key={mon.id}
                  type="button"
                  role="radio"
                  aria-checked={la}
                  aria-label={`${e.nhan || mon.ten}, ${dinhDangGia(gia.sauGiam, thiTruong)}`}
                  onClick={() => setChon(mon.id)}
                  className={`relative min-w-0 flex-1 rounded-[18px] px-[12px] pb-[12px] pt-[14px] text-left ${s.bam}`}
                  style={{ background: MAU.panelTrack, border: `1.5px solid ${la ? MAU.panelAction : MAU.panelTrack}` }}
                >
                  {e.tag ? (
                    <span className="absolute left-[10px] top-[-10px] flex h-[20px] max-w-[90%] items-center rounded-[10px] px-[8px]" style={{ background: MAU.campaignRed }}>
                      <span className="truncate text-[11px] font-bold" style={{ color: MAU.panelText }}>{e.tag}</span>
                    </span>
                  ) : null}
                  <span className="block truncate text-[13px] leading-[17px]" style={{ color: MAU.panelMuted }}>{e.nhan || mon.ten}</span>
                  <span className={`mt-[4px] block truncate font-bold tabular-nums ${s.giaO}`} style={{ color: MAU.panelText }}>
                    {dinhDangGia(gia.sauGiam, thiTruong)}
                  </span>
                  {/* Gạch ngang: giá niêm yết, không bao giờ là giá thành viên. */}
                  {gia.tietKiem > 0 ? (
                    <span className="mt-[1px] block truncate text-[12.5px] leading-[16px] line-through" style={{ color: MAU.panelFaint }}>
                      {dinhDangGia(gia.goc, thiTruong)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {chienDich.ghiChu ? (
            <div className="mt-[14px] flex items-center justify-center gap-[6px]">
              <Icon name="gift" size={14} color={MAU.campaignGold} />
              <span className="line-clamp-2 shrink text-[13px] leading-[18px]" style={{ color: MAU.panelMuted }}>{chienDich.ghiChu}</span>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => datHang(dangChon.mon)}
            className={`mt-[14px] flex h-[52px] w-full items-center justify-center rounded-[26px] text-[17px] font-bold ${s.bam}`}
            style={{ background: MAU.panelAction, color: "#FFFFFF" }}
          >
            <span className="truncate">{chienDich.cta}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
