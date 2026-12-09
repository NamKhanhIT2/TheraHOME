import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { layHoSo } from "@/lib/du-lieu";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { KhungHoSo } from "@/components/ho-so/chung";
import { CaiDatThongBao } from "@/components/ho-so/CaiDatThongBao";

export const metadata: Metadata = { title: "Cài đặt thông báo · TheraHOME" };

/* Cài đặt thông báo. Dịch từ TheraHOME-APP/app/profile/notifications-settings.tsx.
 * (09/12/2026) */
export default async function TrangCaiDatThongBao() {
  const nd = await batBuocDangNhap();
  const hs = await layHoSo(nd.id);
  const b = (v: unknown) => v !== false; // mặc định bật như app (?? true)
  return (
    <KhungHoSo>
      <ThanhQuayLai ve="/ho-so" tieuDe="Cài đặt thông báo" />
      <CaiDatThongBao
        sang={!!hs?.daily_reminder_enabled}
        gioSang={hs?.daily_reminder_time ?? null}
        toi={!!hs?.evening_reminder_enabled}
        gioToi={hs?.evening_reminder_time ?? null}
        congDong={b(hs?.notify_community)}
        binhLuan={b(hs?.notify_comments)}
        traLoi={b(hs?.notify_replies)}
        camXuc={b(hs?.notify_reactions)}
      />
    </KhungHoSo>
  );
}
