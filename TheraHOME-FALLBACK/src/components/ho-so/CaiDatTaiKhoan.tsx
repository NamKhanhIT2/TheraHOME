"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { suaHoSo } from "@/app/hanh-dong";
import { BaoTin } from "@/components/cong-dong/HopThoai";
import { CongTacNho, HangMenu, KINH, NhanMuc, The } from "./chung";

/* Phần client của app/profile/account.tsx.
 *
 * Web không biết khách vào app bằng Google, Apple hay email (bản sao không
 * chép auth.users), nên hàng đầu luôn là "Email" + địa chỉ, và hàng "Đặt mật
 * khẩu mới" luôn hiện — bấm vào thì báo làm trong app (app gửi mã qua Supabase
 * Auth). Đổi ngôn ngữ ghi profiles.language cho app; web vẫn tiếng Việt.
 * (09/12/2026) */

const NGON_NGU = [
  { ma: "vi", nhan: "Tiếng Việt" },
  { ma: "en", nhan: "Tiếng Anh" },
  { ma: "ms", nhan: "Tiếng Malay" },
];

const PHAP_LY = [
  { khoa: "terms", icon: "file-text", nhan: "Điều khoản sử dụng" },
  { khoa: "privacy", icon: "lock", nhan: "Chính sách quyền riêng tư" },
  { khoa: "security", icon: "shield", nhan: "Chính sách bảo mật thông tin" },
  { khoa: "community", icon: "users", nhan: "Quy định cộng đồng" },
];

export function CaiDatTaiKhoan({ email, ngonNgu, chiaSe }: { email: string | null; ngonNgu: string; chiaSe: boolean }) {
  const [nn, setNn] = useState(ngonNgu);
  const [cs, setCs] = useState(chiaSe);
  const [loi, setLoi] = useState(false);

  function doiNn(ma: string) {
    const truoc = nn;
    setNn(ma);
    suaHoSo({ language: ma })
      .then((kq) => { if (kq.loi) throw new Error(kq.loi); })
      .catch(() => { setNn(truoc); setLoi(true); });
  }

  function doiCs(v: boolean) {
    setCs(v);
    suaHoSo({ data_sharing_enabled: v })
      .then((kq) => { if (kq.loi) throw new Error(kq.loi); })
      .catch(() => { setCs(!v); setLoi(true); });
  }

  return (
    <main className="px-5 pt-1">
      <The className="mb-5">
        <div className="flex items-center gap-3 border-b px-4 py-[14px]" style={{ borderColor: KINH.vien }}>
          <Icon name="mail" size={20} color={KINH.xanh} />
          <div className="min-w-0 flex-1">
            <div className="text-[16px] leading-[23px] font-semibold">Email</div>
            {email ? <div className="mt-0.5 truncate text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>{email}</div> : null}
          </div>
        </div>
        {email ? <HangMenu icon="lock" mauIcon={KINH.xanh} nhan="Đặt mật khẩu mới" trongApp="Đặt mật khẩu mới" /> : null}
        <div className="border-b p-4" style={{ borderColor: KINH.vien }}>
          <div className="mb-[10px] flex items-center gap-3">
            <Icon name="book" size={20} color={KINH.xanh} />
            <span className="text-[16px] leading-[23px] font-semibold">Ngôn ngữ</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {NGON_NGU.map((l) => (
              <button
                key={l.ma}
                type="button"
                aria-pressed={nn === l.ma}
                onClick={() => doiNn(l.ma)}
                className="min-w-[47%] grow rounded-[14px] py-[10px] text-[16px] leading-[23px] font-semibold"
                style={{ border: `${nn === l.ma ? 2 : 1}px solid ${nn === l.ma ? KINH.xanh : KINH.vien}`, background: nn === l.ma ? KINH.vien : KINH.mat, color: nn === l.ma ? KINH.xanh : "#fff" }}
              >
                {l.nhan}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-[14px]">
          <Icon name="external-link" size={20} color={KINH.xanh} />
          <div className="flex-1">
            <div className="text-[16px] leading-[23px] font-semibold">Chia sẻ dữ liệu để cải thiện trải nghiệm</div>
            <div className="mt-0.5 text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>Dữ liệu ẩn danh, không dùng cho quảng cáo</div>
          </div>
          <CongTacNho bat={cs} doi={doiCs} nhan="Chia sẻ dữ liệu để cải thiện trải nghiệm" />
        </div>
      </The>

      <NhanMuc>Pháp lý</NhanMuc>
      <The>
        {PHAP_LY.map((r, i) => (
          <HangMenu key={r.khoa} icon={r.icon} mauIcon={KINH.xanh} nhan={r.nhan} href={`/ho-so/phap-ly/${r.khoa}`} cuoi={i === PHAP_LY.length - 1} />
        ))}
      </The>
      {loi ? <BaoTin tieuDe="Có lỗi xảy ra, vui lòng thử lại." noiDung="Vui lòng thử lại." dong={() => setLoi(false)} /> : null}
    </main>
  );
}
