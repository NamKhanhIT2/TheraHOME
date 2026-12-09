"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { ghiDiemDau, xongNgay } from "@/app/hanh-dong";
import { ThangDau } from "./ThangDau";
import { HopLienKetNgoai } from "./HopLienKetNgoai";
import { PhatMux, type DaXem } from "./PhatMux";
import { DangTai, PhatYoutube } from "./PhatYoutube";
import { dongHo } from "./theo-doi-xem";
import s from "@/components/lo-trinh/lo-trinh.module.css";

/* Màn một ngày tập. Dịch từ TheraHOME-APP/app/day/[dayId].tsx.
 *
 * Luật ghi tiến độ của app: xem video là hoàn thành (không có nút "xong").
 * - YouTube: lần đầu trình phát chạy (playing) → xongNgay.
 * - Mux: máy chủ tự đánh dấu xong khi đủ 5 phút xem thật (ghiXemVideo trả
 *   `xong`); tài khoản review thì xong ngay khi bấm phát.
 * Thẻ "Tập cùng chuyên viên" (LiveFormCard) cần camera + mô-đun dáng tập
 * của máy, tự ẩn khi không có — trên web không có nên không vẽ.
 * (09/12/2026) */

export type DuLieuNgay = {
  upId: string;
  dayId: string;
  soNgay: number;
  tenGd: string;
  daXong: boolean;
  /** progressLocked: xem được nhưng không ghi tiến độ. */
  khoaTienDo: boolean;
  /** canRecordWatch */
  ghiDuoc: boolean;
  /** Mở được mà chưa có điểm đau (vào thẳng bằng link): hỏi ở đây. */
  hoiDau: boolean;
  laReview: boolean;
  video: string;
  youtubeId: string;
  muxId: string;
  daXem: DaXem;
  congCuUrl: string;
  congCuNhan: string;
  tongNgay: number;
};

const TEXT = "#FFFFFF";
const MUTED = "rgba(255,255,255,0.65)";
const FAINT = "rgba(255,255,255,0.55)";
const HAIR = "rgba(255,255,255,0.12)";
const RAISED = "rgba(255,255,255,0.06)";
const TICK = "#2F8FFF";
const DONE = "#34C76F";

export function ThanhQuayLai({ tieuDe }: { tieuDe: string }) {
  const router = useRouter();
  // Mở thẳng từ link thì không có trang trước: về Lộ trình (leaveDay).
  const quayLai = () => (window.history.length > 1 ? router.back() : router.replace("/lo-trinh"));
  return (
    <div className="flex items-center gap-[12px] px-[20px] pt-[12px] pb-[2px]">
      <button
        type="button"
        onClick={quayLai}
        aria-label="Quay lại"
        className="grid size-[42px] shrink-0 place-items-center rounded-full active:opacity-55"
        style={{ background: RAISED }}
      >
        <Icon name="chevron-left" size={23} color={TEXT} strokeWidth={2.2} />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-[18px] font-semibold leading-[24px] text-white">{tieuDe}</h1>
    </div>
  );
}

export function ManNgay({ du }: { du: DuLieuNgay }) {
  const router = useRouter();
  const [loiVideo, setLoiVideo] = useState(false);
  // Mux không phát được thì quay về link YouTube: ngày nào có Mux cũng còn link đó.
  const [loiMux, setLoiMux] = useState(false);
  const [tienDo, setTienDo] = useState<{ xem: number; can: number } | null>(null);
  const [daXong, setDaXong] = useState(du.daXong);
  const [hoiDau, setHoiDau] = useState(du.hoiDau);
  const [dangGuiDau, setDangGuiDau] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [mung, setMung] = useState<"lo-trinh" | number | null>(null);
  const dangGhi = useRef(false);

  const muxId = loiMux ? "" : du.muxId;
  const muxKhongReview = !!muxId && !du.laReview;

  function mungNeuMoc(moi: boolean) {
    if (!moi) return;
    const xongLoTrinh = du.soNgay >= du.tongNgay;
    if (xongLoTrinh) setMung("lo-trinh");
    else if (du.soNgay === 7 || du.soNgay === 14) setMung(du.soNgay);
  }

  /* recordWatch: lần đầu khách thật sự bấm phát (trong khung, hoặc link
   * YouTube dự phòng). Máy chủ bỏ qua lần trùng. */
  function ghiXem() {
    if (!du.ghiDuoc || daXong || dangGhi.current) return;
    dangGhi.current = true;
    xongNgay(du.upId, du.dayId)
      .then((kq) => {
        if (kq.loi) throw new Error(kq.loi);
        setDaXong(true);
        mungNeuMoc(true);
        router.refresh();
      })
      .catch(() => {
        dangGhi.current = false;
        window.alert("Có lỗi xảy ra, vui lòng thử lại.\n\nVui lòng thử lại.");
      });
  }

  function baiXong(moi: boolean) {
    setDaXong(true);
    mungNeuMoc(moi);
    router.refresh();
  }

  async function ghiDau(diem: number) {
    if (dangGuiDau) return;
    setDangGuiDau(true);
    try {
      const kq = await ghiDiemDau(du.upId, du.dayId, diem);
      if (kq.loi) throw new Error(kq.loi);
      // Chỉ điểm ĐÃ LƯU mới tính là đã trả lời.
      setHoiDau(false);
    } catch {
      window.alert("Chưa lưu được tin nhắn\n\nVui lòng kiểm tra kết nối mạng rồi thử lại.");
    } finally {
      setDangGuiDau(false);
    }
  }

  const coVideo = !!du.video;

  return (
    <div className="min-h-svh" style={{ background: "#060D14" }}>
      <div className="an-toan-tren mx-auto w-full max-w-[34rem]">
        <ThanhQuayLai tieuDe={`Ngày ${du.soNgay}`} />
        <div className="px-[20px] pt-[4px]" style={{ paddingBottom: "calc(var(--nav-cao) + 40px)" }}>
          <p className="mb-[16px] text-[14px] leading-[19px]" style={{ color: MUTED }}>
            {du.tenGd}
          </p>

          <div className="relative mb-[20px] aspect-video w-full overflow-hidden rounded-[20px] border" style={{ background: RAISED, borderColor: HAIR }}>
            {muxId ? (
              <PhatMux
                key={muxId}
                playbackId={muxId}
                upId={du.upId}
                dayId={du.dayId}
                daXem={du.daXem}
                // Review không bao giờ gặp cổng: xong ngay khi bấm phát.
                onBatDau={() => {
                  if (du.laReview) ghiXem();
                }}
                onTienDo={(xem, can) => setTienDo({ xem, can })}
                onXong={baiXong}
                onLoi={() => setLoiMux(true)}
              />
            ) : du.youtubeId && !loiVideo ? (
              <PhatYoutube videoId={du.youtubeId} onPhat={ghiXem} onLoi={() => setLoiVideo(true)} />
            ) : loiVideo ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-[10px] p-[20px]">
                <Icon name="film" size={28} color={FAINT} />
                <span className="text-center text-[14px] leading-[19px]" style={{ color: MUTED }}>
                  Không thể phát video trong ứng dụng
                </span>
                <a
                  href={du.video}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={ghiXem}
                  className="text-[16px] font-semibold leading-[23px]"
                  style={{ color: TICK }}
                >
                  Mở video bằng YouTube
                </a>
              </div>
            ) : coVideo ? (
              <DangTai />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-[10px] p-[20px]">
                <Icon name="film" size={28} color={FAINT} />
                <span className="text-center text-[14px] leading-[19px]" style={{ color: MUTED }}>
                  Admin chưa gắn đường dẫn video cho ngày này.
                </span>
              </div>
            )}
          </div>

          {/* Mẹo cách XEM, nên xem xong thì bỏ. */}
          {!daXong ? (
            <div className="-mt-[8px] mb-[16px] flex items-start gap-[8px] rounded-[12px] border p-[12px]" style={{ background: RAISED, borderColor: HAIR }}>
              <Icon name="sparkles" size={17} color={TICK} />
              <span className="flex-1 text-[14px] leading-[19px]" style={{ color: MUTED }}>
                Mẹo nhỏ: Chọn chỗ yên tĩnh, đủ rộng để duỗi tay và xoay người thoải mái.
              </span>
            </div>
          ) : null}

          <div className="flex flex-col gap-[12px]">
            {du.khoaTienDo ? (
              <div className="flex items-center gap-[8px] rounded-[12px] border p-[12px]" style={{ background: RAISED, borderColor: HAIR }}>
                <Icon name="lock" size={17} color={MUTED} />
                <span className="flex-1 text-[14px] leading-[19px]" style={{ color: MUTED }}>
                  Bạn vẫn có thể xem video. Ngày này sẽ tự mở khoá khi đến ngày tương ứng trong lộ trình.
                </span>
              </div>
            ) : null}

            {du.ghiDuoc && !daXong ? (
              <div className="flex flex-col gap-[6px] rounded-[14px] border p-[14px]" style={{ background: RAISED, borderColor: HAIR }}>
                <div className="flex items-center gap-[8px]">
                  <Icon name="play" size={19} color={TICK} />
                  <span className="text-[16px] font-semibold leading-[23px]" style={{ color: TICK }}>
                    {muxKhongReview ? "Xem đủ 5 phút để hoàn thành" : "Xem video để hoàn thành"}
                  </span>
                </div>
                {muxKhongReview ? (
                  // Cho thấy đã xem tới đâu, để "bấm phát rồi mà chưa xong" không bị đọc là lỗi.
                  <>
                    <span className="text-[14px] leading-[19px]" style={{ color: MUTED }}>
                      Đã xem {dongHo(Math.min(tienDo?.xem ?? 0, tienDo?.can ?? 300))} / {dongHo(tienDo?.can ?? 300)}. Khi đủ, ngày tập sẽ tự
                      được ghi nhận hoàn thành.
                    </span>
                    <div className="mt-[4px] h-[4px] overflow-hidden rounded-[2px]" style={{ background: HAIR }}>
                      <div
                        className="h-full rounded-[2px] transition-[width] duration-300"
                        style={{ background: TICK, width: `${Math.min(100, Math.round((100 * (tienDo?.xem ?? 0)) / (tienDo?.can || 300)))}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <span className="text-[14px] leading-[19px]" style={{ color: MUTED }}>
                    Nhấn phát video ở khung trên — hệ thống sẽ tự ghi nhận bạn đã hoàn thành ngày tập này.
                  </span>
                )}
              </div>
            ) : null}

            {daXong ? (
              // Một dòng biên nhận, không phải một thẻ.
              <div className="flex items-center gap-[7px] px-[4px] py-[2px]">
                <Icon name="check" size={16} color={DONE} />
                <span className="text-[14px] leading-[19px]" style={{ color: DONE }}>
                  Đã hoàn thành
                </span>
              </div>
            ) : null}

            {/* Link dụng cụ hỗ trợ: Admin để trống thì ẩn hẳn nút. */}
            {du.congCuUrl ? (
              <button
                type="button"
                onClick={() => setLink(du.congCuUrl)}
                className="flex items-center justify-center gap-[8px] rounded-[14px] border py-[15px] active:opacity-70"
                style={{ background: "rgba(20,40,56,0.38)", borderColor: HAIR }}
              >
                <Icon name="external-link" size={18} color={TICK} />
                <span className="truncate text-[16px] font-semibold leading-[20px]" style={{ color: TICK }}>
                  {du.congCuNhan || "Nội dung thêm"}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {link ? <HopLienKetNgoai url={link} onDong={() => setLink(null)} /> : null}
      {hoiDau ? (
        <ThangDau
          soNgay={du.soNgay}
          dangGui={dangGuiDau}
          // Bỏ qua thì thôi, không hỏi lại trong lần mở này.
          onHuy={() => setHoiDau(false)}
          onXong={(d) => void ghiDau(d)}
        />
      ) : null}
      {mung != null ? <HopMung moc={mung} onDong={() => setMung(null)} /> : null}
    </div>
  );
}

/** Alert "🎉 Thành tích mới!" của app khi xong ngày 7, 14 hoặc cả lộ trình. */
function HopMung({ moc, onDong }: { moc: "lo-trinh" | number; onDong: () => void }) {
  const than =
    moc === "lo-trinh" ? "Bạn vừa hoàn thành lộ trình đầu tiên!" : `Bạn vừa hoàn thành ${moc} ngày!`;
  return (
    <div
      className={`${s.mo} fixed inset-0 z-50 flex items-center justify-center p-[24px]`}
      style={{ background: "rgba(8,10,16,0.62)" }}
      onClick={onDong}
      role="alertdialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-[340px] rounded-[20px] border p-[20px] text-center"
        style={{ background: "#1C1A26", borderColor: HAIR }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[18px] font-semibold leading-[24px] text-white">🎉 Thành tích mới!</h2>
        <p className="mt-[8px] text-[14px] leading-[19px]" style={{ color: MUTED }}>
          {than}
          <br />
          <br />
          Chia sẻ thành tích với cộng đồng?
        </p>
        <div className="mt-[18px] flex gap-[8px]">
          <button
            type="button"
            onClick={onDong}
            className="flex-1 rounded-[14px] py-[11px] text-[16px] font-semibold text-white active:opacity-70"
            style={{ background: RAISED }}
          >
            Để sau
          </button>
          <Link
            href="/cong-dong"
            className="flex-1 rounded-[14px] py-[11px] text-[16px] font-semibold text-white active:opacity-70"
            style={{ background: "#5FB8F5" }}
          >
            Chia sẻ
          </Link>
        </div>
      </div>
    </div>
  );
}
