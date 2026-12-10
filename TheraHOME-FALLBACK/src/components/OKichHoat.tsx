"use client";

import { useState, useTransition } from "react";
import { kichHoat } from "@/app/hanh-dong";

/* Ô kích hoạt dùng chung cho Home (khách chưa có lộ trình) và thẻ kích hoạt
 * của Lộ trình — ProductActivateCard của app. Gửi xong là lộ trình mở ngay;
 * Supabase xác nhận ở lần đồng bộ sau (xem kichHoat). (10/12/2026) */
export function OKichHoat({ productId, loiTruoc }: { productId: string; loiTruoc?: string | null }) {
  const [lienHe, setLienHe] = useState("");
  const [loi, setLoi] = useState<string | null>(null);
  const [dangGui, batDau] = useTransition();
  const laEmail = lienHe.includes("@");

  function gui() {
    if (!lienHe.trim() || dangGui) return;
    setLoi(null);
    batDau(async () => {
      const r = await kichHoat(productId, lienHe);
      if (r?.loi) setLoi(r.loi);
    });
  }

  return (
    <div className="mt-[16px] flex w-full flex-col gap-[10px]">
      {loiTruoc && !loi ? (
        <p className="rounded-[12px] px-[12px] py-[8px] text-center text-[13px] leading-[18px]" style={{ background: "rgba(229,72,77,0.14)", color: "#FFB4B6" }}>
          Lần kích hoạt trước chưa thành công: chưa tìm thấy đơn hàng với số điện thoại/email đó. Bạn kiểm tra lại, hoặc nhắn TheraHOME để được hỗ trợ.
        </p>
      ) : null}
      <input
        value={lienHe}
        onChange={(e) => setLienHe(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && gui()}
        inputMode={laEmail ? "email" : "tel"}
        autoComplete="tel"
        placeholder="Số điện thoại hoặc email đặt hàng"
        className="h-[50px] w-full rounded-[14px] border px-[16px] text-[16px] text-white outline-none placeholder:text-white/40"
        style={{ background: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.14)" }}
      />
      {loi ? (
        <p className="text-center text-[13px] leading-[18px]" style={{ color: "#FF8A8E" }} role="alert">
          {loi}
        </p>
      ) : null}
      <button
        type="button"
        onClick={gui}
        disabled={!lienHe.trim() || dangGui}
        className="h-[50px] w-full rounded-full text-[16px] font-semibold text-white disabled:opacity-50"
        style={{ background: "#E5484D" }}
      >
        {dangGui ? "Đang kích hoạt…" : "Kích hoạt"}
      </button>
    </div>
  );
}
