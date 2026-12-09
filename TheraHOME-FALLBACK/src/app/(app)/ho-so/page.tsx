import type { Metadata } from "next";
import Link from "next/link";
import { batBuocDangNhap } from "@/lib/phien";
import { chonChuongTrinh, docTheoChu, layHoSo, layTienDo } from "@/lib/du-lieu";
import { dangXuat } from "@/app/dang-nhap/hanh-dong";
import { Icon } from "@/components/Icon";
import { AnhHoSo } from "@/components/cong-dong/AnhDaiDien";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { HangMenu, KINH, KhungHoSo, NutTrongApp, The } from "@/components/ho-so/chung";
import { cookies } from "next/headers";

export const metadata: Metadata = { title: "Hồ sơ · TheraHOME" };

/* Màn Hồ sơ. Dịch từ TheraHOME-APP/app/profile/index.tsx (tone glass):
 * ảnh 84 + tên + "Ngày x/y · n ngày liên tiếp", hai ô số, thẻ menu, thẻ
 * quyền riêng tư, nút Đăng xuất, chữ Xoá tài khoản.
 *
 * Trên web: Gói của bạn / Mời bạn bè / Lịch hẹn / Xoá tài khoản cần máy chủ
 * hoặc thanh toán của app nên giữ chỗ và báo "Có trong app". Apple Health
 * bỏ (app chỉ hiện trên iOS). (09/12/2026) */
export default async function TrangHoSo() {
  const nd = await batBuocDangNhap();
  const daChon = (await cookies()).get("san_pham")?.value ?? null;
  const [hs, ct, goi] = await Promise.all([layHoSo(nd.id), chonChuongTrinh(nd.id, daChon), docTheoChu("user_subscriptions", nd.id)]);
  const td = ct ? await layTienDo(nd.id, ct) : null;
  // = RPC active_plan_code(): status 'active', chưa thu hồi, còn hạn → hàng
  // đầu đổi "Nâng cấp gói" thành "Gói của bạn".
  // eslint-disable-next-line react-hooks/purity -- Server Component, chạy một lần mỗi yêu cầu
  const bayGio = Date.now();
  const coGoi = goi.some((g) => g.status === "active" && !g.revoked_at && (!g.current_period_end || Date.parse(g.current_period_end) > bayGio));

  return (
    <KhungHoSo>
      <ThanhQuayLai ve="/" tieuDe="Hồ sơ" />
      <main className="px-5 pt-1">
        <div className="mt-3 mb-[22px] flex flex-col items-center gap-[10px]">
          <Link href="/ho-so/sua" aria-label="Chỉnh sửa hồ sơ">
            <AnhHoSo anh={hs?.avatar_url ?? null} co={84} sua />
          </Link>
          <h1 className="text-center text-[22px] leading-[28px] font-bold">{String(hs?.full_name ?? "").trim() || "Người dùng"}</h1>
          {ct && td ? (
            <p className="text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>
              Ngày {td.ngaySo}/{td.tongNgayTruyCap} · {ct.chuoi} ngày liên tiếp
            </p>
          ) : null}
        </div>

        <div className="mb-5 flex gap-3">
          {[
            [String(td?.soBuoiXong ?? 0), "buổi đã tập"],
            [`${ct?.tuanThu ?? 0}%`, "tuân thủ"],
          ].map(([so, nhan]) => (
            <div key={nhan} className="flex flex-1 flex-col items-center rounded-[14px] p-4" style={{ background: KINH.noi }}>
              <span className="text-[22px] leading-[28px] font-bold">{so}</span>
              <span className="mt-0.5 text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>{nhan}</span>
            </div>
          ))}
        </div>

        <The className="mb-5">
          <HangMenu icon="crown" nhan={coGoi ? "Gói của bạn" : "Nâng cấp gói"} />
          <HangMenu icon="users" nhan="Mời bạn bè" />
          <HangMenu icon="pencil" nhan="Chỉnh sửa hồ sơ" href="/ho-so/sua" />
          <HangMenu icon="calendar" nhan="Lịch hẹn với chuyên viên" />
          <HangMenu icon="bell" nhan="Nhắc nhở tập luyện" href="/ho-so/thong-bao" />
          <HangMenu icon="grid" nhan="Cài đặt tài khoản" href="/ho-so/tai-khoan" />
          <HangMenu icon="phone" nhan="Trợ giúp & hỗ trợ" href="/ho-so/tro-giup" cuoi />
        </The>

        <The className="mb-3">
          <HangMenu icon="lock" nhan="Chính sách quyền riêng tư" href="/ho-so/phap-ly/privacy" cuoi />
        </The>

        <form action={dangXuat}>
          <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-[14px] py-[14px] active:opacity-70" style={{ background: KINH.noi }}>
            <Icon name="log-out" size={18} color={KINH.do} />
            <span className="text-[16px] leading-[23px] font-semibold" style={{ color: KINH.do }}>Đăng xuất</span>
          </button>
        </form>
        {/* Xoá tài khoản không hoàn tác được và app bắt xác minh lại — làm trong app. */}
        <NutTrongApp tieuDe="Xoá tài khoản" className="mt-1 w-full py-[14px] text-center text-[16px] leading-[23px] font-semibold" style={{ color: KINH.chuNhat }}>
          Xoá tài khoản
        </NutTrongApp>
      </main>
    </KhungHoSo>
  );
}
