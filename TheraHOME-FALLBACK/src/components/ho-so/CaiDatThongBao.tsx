"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { suaHoSo } from "@/app/hanh-dong";
import { BaoTin } from "@/components/cong-dong/HopThoai";
import { CO_TRONG_APP } from "@/components/cong-dong/chung";
import { CongTacNho, KINH, NhanMuc, The } from "./chung";

/* Phần client của app/profile/notifications-settings.tsx.
 *
 * Nhắc Sáng / Tối / uống nước là thông báo HẸN GIỜ TRÊN MÁY (expo-
 * notifications lên lịch cục bộ) nên web chỉ hiện trạng thái đang lưu và bấm
 * vào thì báo "Có trong app"; lệnh ghi hộ web_ghi_ho cũng không có các cột
 * nhắc giờ. Bốn công tắc Cộng đồng là cột profiles → ghi được từ web.
 * (09/12/2026) */

const GIO_NUOC = ["09:00", "11:00", "14:00", "16:30", "20:00"]; // WATER_TIMES

function gio(v: string | null) {
  return v ? v.slice(0, 5) : "--:--";
}

export function CaiDatThongBao(p: {
  sang: boolean;
  gioSang: string | null;
  toi: boolean;
  gioToi: string | null;
  congDong: boolean;
  binhLuan: boolean;
  traLoi: boolean;
  camXuc: boolean;
}) {
  const [bao, setBao] = useState(false);
  const [loi, setLoi] = useState(false);
  const [gt, setGt] = useState({ notify_community: p.congDong, notify_comments: p.binhLuan, notify_replies: p.traLoi, notify_reactions: p.camXuc });

  function doi(cot: keyof typeof gt, v: boolean) {
    setGt((s) => ({ ...s, [cot]: v }));
    suaHoSo({ [cot]: v })
      .then((kq) => { if (kq.loi) throw new Error(kq.loi); })
      .catch(() => { setGt((s) => ({ ...s, [cot]: !v })); setLoi(true); });
  }

  return (
    <main className="px-5 pt-1">
      <NhanMuc className="mt-[10px]">Thông báo</NhanMuc>
      <The>
        <Hang icon="sun" tieu="Sáng" phu="Nhận thông báo khi đến giờ tập" bat={p.sang} onDoi={() => setBao(true)} trongApp onApp={() => setBao(true)} />
        {p.sang ? <HangGio onBam={() => setBao(true)} gio={gio(p.gioSang)} /> : null}
        <Hang icon="moon" tieu="Tối" phu="Nhận thông báo khi đến giờ tập" bat={p.toi} onDoi={() => setBao(true)} trongApp onApp={() => setBao(true)} />
        {p.toi ? <HangGio onBam={() => setBao(true)} gio={gio(p.gioToi)} /> : null}
        <Hang icon="droplet" tieu="Nhắc tôi uống nước" phu={`Nhắc vào ${GIO_NUOC.join(" · ")}`} bat={false} onDoi={() => setBao(true)} trongApp onApp={() => setBao(true)} cuoi />
      </The>

      <NhanMuc className="mt-[22px]">Cộng đồng</NhanMuc>
      <The>
        <Hang icon="bell" tieu="Cộng đồng" phu="Bật/tắt tất cả thông báo đẩy từ Cộng đồng" bat={gt.notify_community} onDoi={(v) => doi("notify_community", v)} />
        <Hang icon="message-circle" tieu="Bình luận" phu="Khi ai đó bình luận về bài viết của bạn" bat={gt.notify_comments} onDoi={(v) => doi("notify_comments", v)} />
        <Hang icon="message-circle" tieu="Trả lời" phu="Khi ai đó trả lời bình luận của bạn" bat={gt.notify_replies} onDoi={(v) => doi("notify_replies", v)} />
        <Hang icon="heart" tieu="Cảm xúc" phu="Khi ai đó bày tỏ cảm xúc về bài viết/bình luận của bạn" bat={gt.notify_reactions} onDoi={(v) => doi("notify_reactions", v)} cuoi />
      </The>

      {bao ? <BaoTin tieuDe="Nhắc nhở tập luyện" noiDung={`Nhắc giờ tập và uống nước được hẹn ngay trên điện thoại. ${CO_TRONG_APP}`} dong={() => setBao(false)} /> : null}
      {loi ? <BaoTin tieuDe="Có lỗi xảy ra, vui lòng thử lại." noiDung="Vui lòng thử lại." dong={() => setLoi(false)} /> : null}
    </main>
  );
}

/** ToggleRow của màn cài đặt. `trongApp` = công tắc chỉ báo "Có trong app". */
function Hang({ icon, tieu, phu, bat, onDoi, cuoi, trongApp, onApp }: { icon: string; tieu: string; phu?: string; bat: boolean; onDoi: (v: boolean) => void; cuoi?: boolean; trongApp?: boolean; onApp?: () => void }) {
  return (
    <div className={`flex items-center gap-3 px-4 py-[14px] ${cuoi ? "" : "border-b"}`} style={{ borderColor: KINH.vien }}>
      <Icon name={icon} size={20} color={KINH.xanh} />
      <div className="flex-1">
        <div className="text-[16px] leading-[23px] font-semibold">{tieu}</div>
        {phu ? <div className="mt-0.5 text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>{phu}</div> : null}
      </div>
      <CongTacNho bat={bat} doi={trongApp && onApp ? () => onApp() : onDoi} nhan={tieu} />
    </div>
  );
}

/** TimeRow: "Giờ nhắc nhở" + viên giờ. */
function HangGio({ gio, onBam }: { gio: string; onBam: () => void }) {
  return (
    <div className="flex items-center gap-3 border-b px-4 py-[14px]" style={{ borderColor: KINH.vien }}>
      <Icon name="clock" size={20} color={KINH.xanh} />
      <span className="flex-1 text-[16px] leading-[23px] font-semibold">Giờ nhắc nhở</span>
      <button type="button" onClick={onBam} className="rounded-[14px] px-3 py-2 text-[16px] font-bold tabular-nums" style={{ background: KINH.vien, color: KINH.xanh }}>
        {gio}
      </button>
    </div>
  );
}
