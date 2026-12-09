import type { Metadata } from "next";
import Image from "next/image";
import { batBuocDangNhap } from "@/lib/phien";
import { layCauHinh } from "@/lib/du-lieu";
import { Icon } from "@/components/Icon";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { KINH, KhungHoSo, NutTrongApp } from "@/components/ho-so/chung";
import { CauHoi } from "@/components/ho-so/CauHoi";

export const metadata: Metadata = { title: "Trợ giúp & hỗ trợ · TheraHOME" };

/* Trợ giúp & hỗ trợ. Dịch từ TheraHOME-APP/app/profile/help.tsx.
 * Câu hỏi: bảng faq_items không được chép sang D1 nên dùng bộ đóng gói của
 * useFaqItems (đúng thứ app hiện khi chưa tải được). TheraAI và chat với đội
 * hỗ trợ là màn chat của app → "Có trong app"; web không biết chuyên viên có
 * đang trực không nên hiện dòng ngoại tuyến. Hotline chỉ hiện khi app_config
 * có số, như app. (09/12/2026) */

const FAQ = [
  ["Làm sao để mở khóa ngày tiếp theo?", "Các ngày trong lộ trình tự mở khoá theo thời gian: mỗi ngày mở một ngày mới vào 0h. Xem video bài tập để ghi nhận hoàn thành ngày hôm đó."],
  ["Tôi có thể đổi vùng tập không?", "Có, vào Chỉnh sửa hồ sơ để thay đổi vùng đang tập bất cứ lúc nào."],
  ["Ứng dụng có thay thế bác sĩ không?", "Không. TheraHOME hỗ trợ vận động, không thay thế chẩn đoán hay điều trị y khoa."],
  ["Thiết bị TheraHOME là gì?", "TheraNECK/TheraBACK là dụng cụ hỗ trợ thư giãn cơ và tập luyện tại nhà, không phải thiết bị y tế. Thiết bị không đo lường chỉ số sức khỏe và không kết nối dữ liệu với ứng dụng; ứng dụng cung cấp video hướng dẫn tập luyện đi kèm thiết bị."],
];

const THE = "flex w-full items-center gap-3 rounded-[20px] border p-4 text-left active:opacity-80";

export default async function TrangTroGiup() {
  await batBuocDangNhap();
  const ch = await layCauHinh();
  const hotline = (ch.get("support_hotline") ?? "").trim();
  const nhanHotline = ch.get("support_hotline_label") ?? "";
  const email = ch.get("support_email") || "support@therahomeai.com";
  const kieu = { borderColor: KINH.vien, background: KINH.mat };

  return (
    <KhungHoSo>
      <ThanhQuayLai ve="/ho-so" tieuDe="Trợ giúp & hỗ trợ" />
      <main className="px-5 pt-1">
        <h2 className="mb-[10px] text-[20px] leading-[26px] font-bold">Câu hỏi thường gặp</h2>
        <div className="mb-6 overflow-hidden rounded-[20px] border" style={kieu}>
          {FAQ.map(([q, a]) => (
            <CauHoi key={q} q={q} a={a} />
          ))}
        </div>

        <h2 className="mb-[10px] text-[20px] leading-[26px] font-bold">Nguồn tham khảo</h2>
        <div className="mb-6 rounded-[20px] border p-[14px]" style={kieu}>
          <p className="text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>
            Nội dung tập luyện trong ứng dụng được xây dựng dựa trên khuyến nghị về hoạt động thể chất của Tổ chức Y tế Thế giới (WHO) và chỉ mang tính tham khảo, không phải tư vấn y tế.
          </p>
          <a href="https://www.who.int/news-room/fact-sheets/detail/physical-activity" target="_blank" rel="noreferrer" className="mt-2 inline-block text-[14px] leading-[19px] font-semibold" style={{ color: KINH.xanh }}>
            WHO — Khuyến nghị về hoạt động thể chất
          </a>
        </div>

        <h2 className="mb-[10px] text-[20px] leading-[26px] font-bold">Liên hệ hỗ trợ</h2>
        <div className="flex flex-col gap-[10px]">
          <NutTrongApp tieuDe="TheraAI" className={THE} style={kieu}>
            <Image src="/ai-assistant.webp" alt="" width={36} height={36} className="size-9 rounded-full object-cover" />
            <span className="flex-1">
              <span className="block text-[16px] leading-[23px] font-semibold">TheraAI</span>
              <span className="block text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>Trả lời tức thì, mọi lúc</span>
            </span>
            <Icon name="chevron-right" size={16} color={KINH.chuNhat} />
          </NutTrongApp>
          <NutTrongApp tieuDe="Đội ngũ hỗ trợ TheraHOME" className={THE} style={kieu}>
            <Image src="/therahome-specialist.webp" alt="" width={36} height={36} className="size-9 rounded-full object-cover" />
            <span className="flex-1">
              <span className="block text-[16px] leading-[23px] font-semibold">Đội ngũ hỗ trợ TheraHOME</span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: KINH.chuNhat }} />
                <span className="text-[14px] leading-[19px]" style={{ color: KINH.chuNhat }}>Ngoại tuyến · Phản hồi trong 24h</span>
              </span>
            </span>
            <Icon name="chevron-right" size={16} color={KINH.chuNhat} />
          </NutTrongApp>
          {hotline ? (
            <a href={`tel:${hotline}`} className={THE} style={kieu}>
              <Icon name="external-link" size={20} color={KINH.xanh} />
              <span className="flex-1">
                <span className="block text-[16px] leading-[23px] font-semibold">Hotline hỗ trợ</span>
                {nhanHotline ? <span className="block text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>{nhanHotline}</span> : null}
              </span>
            </a>
          ) : null}
          <a href={`mailto:${email}`} className={THE} style={kieu}>
            <Icon name="external-link" size={20} color={KINH.xanh} />
            <span className="flex-1">
              <span className="block text-[16px] leading-[23px] font-semibold">Email hỗ trợ</span>
              <span className="block text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>{email}</span>
            </span>
          </a>
        </div>
      </main>
    </KhungHoSo>
  );
}
