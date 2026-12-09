"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import type { NgayLT } from "./LoTrinh";

/* Lộ trình dạng một tháng. Dịch từ
 * TheraHOME-APP/src/components/roadmap/RoadmapCalendar.tsx.
 *
 * Ngày của lộ trình suy ra chứ không lưu: ngày 1 là ngày kích hoạt, ngày N
 * là N-1 ngày sau. Mọi phép tính ngày làm trên chuỗi YYYY-MM-DD theo UTC,
 * vì "hôm nay" và ngày kích hoạt đã được máy chủ quy về múi giờ của khách —
 * dùng giờ của trình duyệt ở đây sẽ lệch dấu tick sang ô bên cạnh.
 *
 * Lưới luôn cao đúng 5 hàng: tháng 6 hàng thì nén 6 hàng vào chiều cao 5,
 * tháng 4 hàng thì thêm một tuần mờ — thẻ không bao giờ đổi chiều cao.
 * (09/12/2026) */

const THU = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const SO_HANG = 5;
const CAO_HANG = 52;
const CAO_DAU = 14;
const TRON_TOI_DA = 32;

const MUTED = "rgba(255,255,255,0.65)";
const FAINT = "rgba(255,255,255,0.55)";
const TICK = "#2F8FFF";
const FOCUS = "#E5484D";
const MISSED = "#FF5A5F";
const HAIR = "rgba(255,255,255,0.12)";

function khoa(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}
function utc(chuoi: string) {
  const [y, m, d] = chuoi.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}
const NGAY_MS = 86_400_000;

export function LichThang({
  ngay,
  ngayKichHoat,
  homNay,
  soXong,
  tongNgay,
  onChon,
}: {
  ngay: NgayLT[];
  ngayKichHoat: string;
  homNay: string;
  soXong: number;
  tongNgay: number;
  onChon: (n: NgayLT) => void;
}) {
  const [nam0, thang0] = homNay.split("-").map(Number);
  const [thang, setThang] = useState({ y: nam0, m: thang0 - 1 });

  const theoNgay = useMemo(() => {
    const m = new Map<string, NgayLT>();
    const dau = utc(ngayKichHoat);
    for (const n of ngay) m.set(khoa(dau + (n.soNgay - 1) * NGAY_MS), n);
    return m;
  }, [ngay, ngayKichHoat]);

  const { tuan, caoHang, tron } = useMemo(() => {
    const dauThang = Date.UTC(thang.y, thang.m, 1);
    const truoc = (new Date(dauThang).getUTCDay() + 6) % 7;
    const dai = new Date(Date.UTC(thang.y, thang.m + 1, 0)).getUTCDate();
    const hang = Math.max(Math.ceil((truoc + dai) / 7), SO_HANG);
    const batDau = dauThang - truoc * NGAY_MS;
    const cao = (CAO_HANG * SO_HANG) / hang;
    return {
      tuan: Array.from({ length: hang }, (_, r) => Array.from({ length: 7 }, (_, c) => batDau + (r * 7 + c) * NGAY_MS)),
      caoHang: cao,
      tron: Math.min(TRON_TOI_DA, Math.floor(cao - CAO_DAU)),
    };
  }, [thang]);

  const thangNay = thang.y === nam0 && thang.m === thang0 - 1;
  const tienDo = tongNgay > 0 ? Math.min(1, soXong / tongNgay) : 0;
  const doiThang = (d: number) => setThang((t) => ({ y: t.m + d < 0 ? t.y - 1 : t.m + d > 11 ? t.y + 1 : t.y, m: (t.m + d + 12) % 12 }));

  return (
    <div className="mt-[12px] rounded-[22px] border p-[16px]" style={{ background: "rgba(20,40,56,0.38)", borderColor: HAIR }}>
      <div className="flex items-center gap-[2px]">
        <button type="button" aria-label="Tháng trước" onClick={() => doiThang(-1)} className="grid h-[36px] w-[32px] place-items-center active:opacity-55">
          <Icon name="chevron-left" size={20} color={MUTED} strokeWidth={2.2} />
        </button>
        <span className="min-w-0 shrink truncate text-[18px] font-bold leading-[24px] tracking-[-0.2px] text-white">
          Tháng {thang.m + 1}, {thang.y}
        </span>
        <button type="button" aria-label="Tháng sau" onClick={() => doiThang(1)} className="grid h-[36px] w-[32px] place-items-center active:opacity-55">
          <Icon name="chevron-right" size={20} color={MUTED} strokeWidth={2.2} />
        </button>
        <span className="flex-1" />
        {thangNay ? null : (
          <button
            type="button"
            onClick={() => setThang({ y: nam0, m: thang0 - 1 })}
            className="rounded-full border px-[14px] py-[7px] text-[12px] font-medium leading-[17px] active:opacity-60"
            style={{ borderColor: TICK, color: TICK }}
          >
            Hôm nay
          </button>
        )}
      </div>

      <div className="mt-[10px] flex">
        {THU.map((t) => (
          <span key={t} className="flex-1 text-center text-[12px] font-medium leading-[17px]" style={{ color: FAINT }}>
            {t}
          </span>
        ))}
      </div>

      <div className="mt-[2px]">
        {tuan.map((hang, i) => (
          <div key={i} className="flex">
            {hang.map((ms) => {
              const k = khoa(ms);
              const trongThang = new Date(ms).getUTCMonth() === thang.m;
              const n = theoNgay.get(k);
              const laHomNay = k === homNay;
              const xong = n?.trangThai === "done";
              // Ngày đã qua mà chưa làm khác ngày chưa tới — vòng đỏ rỗng.
              const lo = !!n && !xong && !laHomNay && k < homNay;
              const sapToi = !!n && !xong && !laHomNay && !lo;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!n}
                  aria-label={n ? `Ngày ${n.soNgay}` : undefined}
                  onClick={() => n && onChon(n)}
                  className="flex flex-1 flex-col items-center justify-center enabled:active:opacity-60"
                  style={{ height: caoHang }}
                >
                  <span
                    className="grid place-items-center rounded-full"
                    style={{ width: tron, height: tron, background: laHomNay ? FOCUS : undefined }}
                  >
                    <span
                      className={`text-[15px] leading-[20px] ${laHomNay ? "font-bold" : "font-normal"}`}
                      style={{ color: laHomNay ? "#fff" : trongThang ? "#fff" : FAINT }}
                    >
                      {new Date(ms).getUTCDate()}
                    </span>
                  </span>
                  <span className="grid place-items-center" style={{ height: CAO_DAU }}>
                    {xong ? (
                      <span className="grid size-[14px] place-items-center rounded-full" style={{ background: TICK }}>
                        <Icon name="check" size={9} color="#fff" strokeWidth={4} />
                      </span>
                    ) : lo ? (
                      <span className="size-[13px] rounded-full border-[1.8px]" style={{ borderColor: MISSED }} />
                    ) : sapToi ? (
                      <span className="size-[5px] rounded-full" style={{ background: MUTED }} />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-[10px] flex items-center gap-[14px]">
        <span className="flex min-w-0 shrink items-center gap-[5px]">
          <span className="grid size-[14px] shrink-0 place-items-center rounded-full" style={{ background: TICK }}>
            <Icon name="check" size={9} color="#fff" strokeWidth={4} />
          </span>
          <span className="truncate text-[12px] font-medium leading-[16px]" style={{ color: MUTED }}>Đã hoàn thành</span>
        </span>
        <span className="flex min-w-0 shrink items-center gap-[5px]">
          <span className="size-[10px] shrink-0 rounded-full border-[1.6px]" style={{ borderColor: MISSED }} />
          <span className="truncate text-[12px] font-medium leading-[16px]" style={{ color: MUTED }}>Chưa hoàn thành</span>
        </span>
        <span className="flex min-w-0 shrink items-center gap-[5px]">
          <span className="size-[7px] shrink-0 rounded-full" style={{ background: MUTED }} />
          <span className="truncate text-[12px] font-medium leading-[16px]" style={{ color: MUTED }}>Sắp tới</span>
        </span>
      </div>

      <div className="mt-[14px] flex items-baseline justify-between border-t pt-[14px]" style={{ borderColor: HAIR }}>
        <span className="text-[17px] font-bold leading-[22px] text-white">
          {soXong}/{tongNgay} ngày
        </span>
        <span className="text-[12px] font-medium leading-[17px]" style={{ color: MUTED }}>Tiến trình</span>
      </div>
      <div className="mt-[8px] h-[7px] overflow-hidden rounded-[4px]" style={{ background: "rgba(255,255,255,0.06)" }}>
        <div className="h-full rounded-[4px]" style={{ width: `${tienDo * 100}%`, background: TICK }} />
      </div>
    </div>
  );
}
