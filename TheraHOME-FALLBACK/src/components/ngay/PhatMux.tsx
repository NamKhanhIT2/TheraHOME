"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { Icon } from "@/components/Icon";
import { ghiXemVideo } from "@/app/hanh-dong";
import { anhMux, canXem, luongMux, taoBoDem, viTriTiepTuc } from "./theo-doi-xem";

/* Bài học phát từ Mux. Dịch từ TheraHOME-APP/src/components/day/MuxLessonPlayer.tsx.
 *
 * Safari phát HLS sẵn; trình duyệt khác dùng hls.js (nạp lười, chỉ khi
 * ngày có Mux). Đếm lát 10 giây đã xem (theo-doi-xem.ts) và gửi
 * ghiXemVideo khi: tạm dừng, hết bài, ẩn trang/rời trang, rời màn, đủ 5
 * phút, và mỗi 60 giây lúc đang phát — cùng nhịp với app, vì giới hạn của
 * dự án là SỐ yêu cầu. Lần gửi không có gì mới thì bỏ.
 *
 * Không có phần "xoay ngang phủ màn hình" của app: trên web nút toàn màn
 * hình của <video> làm việc đó. (09/12/2026) */

const GUI_MOI_MS = 60_000;

export type DaXem = { buckets: number[]; viTri: number; thoiLuong: number } | null;

export function PhatMux({
  playbackId,
  upId,
  dayId,
  daXem,
  onBatDau,
  onTienDo,
  onXong,
  onLoi,
}: {
  playbackId: string;
  upId: string | null;
  dayId: string;
  daXem: DaXem;
  onBatDau: () => void;
  onTienDo: (xem: number, can: number) => void;
  onXong: (moi: boolean) => void;
  onLoi: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [batDau, setBatDau] = useState(false);
  const [dangTai, setDangTai] = useState(false);

  const [boDem] = useState(taoBoDem);
  const dangPhat = useRef(false);
  const daBatDau = useRef(false);
  const lanDau = useRef(true);
  const viTriDaGui = useRef(-1);
  const dangGui = useRef(false);
  const guiLai = useRef(false);
  const tiepTuc = useRef(0);
  const daTiepTuc = useRef(false);
  const thoiLuong = useRef(0);
  const viTri = useRef(0);
  const daGuiNguong = useRef(false);
  const daBaoXong = useRef(false);
  const daBaoXem = useRef(-1);
  const cb = useRef({ onBatDau, onTienDo, onXong, onLoi });
  useLayoutEffect(() => {
    cb.current = { onBatDau, onTienDo, onXong, onLoi };
  });

  const baoTienDo = useCallback(() => {
    const x = boDem.daXem();
    if (x === daBaoXem.current) return;
    daBaoXem.current = x;
    cb.current.onTienDo(x, canXem(thoiLuong.current));
  }, [boDem]);

  // Lần xem trước: các lát đã có tính vào 5 phút, và chỗ phát tiếp.
  useEffect(() => {
    if (!daXem) {
      baoTienDo();
      return;
    }
    tiepTuc.current = viTriTiepTuc(daXem.viTri, daXem.thoiLuong);
    boDem.gieo(daXem.buckets);
    if (daXem.thoiLuong > 0) thoiLuong.current = daXem.thoiLuong;
    baoTienDo();
  }, [daXem, boDem, baoTienDo]);

  // Bản gui mới nhất, cho các trình nghe sự kiện gắn một lần.
  const guiRef = useRef<() => void>(() => {});
  const gui = useCallback(() => {
    if (!upId || !daBatDau.current) return;
    if (dangGui.current) {
      guiLai.current = true;
      return;
    }
    const v = video.current;
    let vt = Math.floor(v?.currentTime || 0);
    let tl = Math.floor(Number.isFinite(v?.duration) ? v!.duration : 0);
    if (tl <= 0) tl = thoiLuong.current;
    if (vt <= 0) vt = viTri.current;
    const lat = boDem.layMoi();
    if (lat.length === 0 && vt === viTriDaGui.current) return;
    const phienMoi = lanDau.current;
    dangGui.current = true;
    ghiXemVideo({ upId, dayId, playbackId, thoiLuong: tl, viTri: vt, buckets: lat, phienMoi })
      .then((kq) => {
        if (kq.loi) throw new Error(kq.loi);
        lanDau.current = false;
        viTriDaGui.current = vt;
        if (kq.xong && !daBaoXong.current) {
          daBaoXong.current = true;
          cb.current.onXong(true);
        }
      })
      .catch(() => boDem.traLai(lat))
      .finally(() => {
        dangGui.current = false;
        if (guiLai.current) {
          guiLai.current = false;
          guiRef.current();
        }
      });
  }, [upId, dayId, playbackId, boDem]);
  useLayoutEffect(() => {
    guiRef.current = gui;
  });

  // Nạp luồng: HLS gốc trước (Safari/iOS), không thì hls.js.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const url = luongMux(playbackId);
    let hls: Hls | null = null;
    let huy = false;
    // hls.js trước, HLS gốc sau. Chrome mới cũng trả "maybe" cho HLS gốc
    // nhưng có bản phát không nổi (thấy trong khung xem trước 09/12/2026),
    // nên chỉ dùng HLS gốc khi không có MediaSource (Safari iPhone cũ).
    void import("hls.js").then(({ default: H }) => {
      if (huy) return;
      if (H.isSupported()) {
        hls = new H({ capLevelToPlayerSize: true });
        hls.on(H.Events.ERROR, (_e, d) => {
          if (d.fatal) cb.current.onLoi();
        });
        hls.loadSource(url);
        hls.attachMedia(v);
      } else if (v.canPlayType("application/vnd.apple.mpegurl")) {
        v.src = url;
      } else {
        cb.current.onLoi();
      }
    });
    return () => {
      huy = true;
      hls?.destroy();
    };
  }, [playbackId]);

  // Đồng hồ của trình phát → bộ đếm; đủ 5 phút thì gửi ngay để ngày xong
  // trong lúc khách còn đang xem.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const capNhat = () => {
      boDem.tick(v.currentTime, dangPhat.current);
      if (Number.isFinite(v.currentTime) && v.currentTime > 0) viTri.current = Math.floor(v.currentTime);
      if (Number.isFinite(v.duration) && v.duration > 0) thoiLuong.current = Math.floor(v.duration);
      baoTienDo();
      if (!daGuiNguong.current && boDem.daXem() >= canXem(thoiLuong.current)) {
        daGuiNguong.current = true;
        guiRef.current();
      }
    };
    const phat = () => {
      dangPhat.current = true;
      setDangTai(false);
      if (!daBatDau.current) {
        daBatDau.current = true;
        setBatDau(true);
        cb.current.onBatDau();
      }
    };
    const dung = () => {
      // Đóng lần đọc dở rồi báo: tạm dừng là cách một phiên hay kết thúc nhất.
      boDem.tick(v.currentTime, false);
      dangPhat.current = false;
      guiRef.current();
    };
    const coThe = () => {
      if (!daTiepTuc.current && tiepTuc.current > 0) {
        daTiepTuc.current = true;
        v.currentTime = tiepTuc.current;
      }
    };
    const loi = () => cb.current.onLoi();
    const cho = () => setDangTai(true);
    const het = () => setDangTai(false);
    v.addEventListener("timeupdate", capNhat);
    v.addEventListener("playing", phat);
    v.addEventListener("pause", dung);
    v.addEventListener("ended", dung);
    v.addEventListener("loadedmetadata", coThe);
    v.addEventListener("error", loi);
    v.addEventListener("waiting", cho);
    v.addEventListener("canplay", het);
    return () => {
      v.removeEventListener("timeupdate", capNhat);
      v.removeEventListener("playing", phat);
      v.removeEventListener("pause", dung);
      v.removeEventListener("ended", dung);
      v.removeEventListener("loadedmetadata", coThe);
      v.removeEventListener("error", loi);
      v.removeEventListener("waiting", cho);
      v.removeEventListener("canplay", het);
    };
  }, [boDem, baoTienDo]);

  // Mỗi phút lúc đang phát; ẩn trang, rời trang, rời màn: báo luôn.
  useEffect(() => {
    const hen = setInterval(() => {
      if (dangPhat.current) guiRef.current();
    }, GUI_MOI_MS);
    const an = () => {
      if (document.visibilityState === "hidden") {
        boDem.tick(video.current?.currentTime ?? 0, false);
        guiRef.current();
      }
    };
    const roi = () => guiRef.current();
    document.addEventListener("visibilitychange", an);
    window.addEventListener("pagehide", roi);
    return () => {
      clearInterval(hen);
      document.removeEventListener("visibilitychange", an);
      window.removeEventListener("pagehide", roi);
      boDem.tick(viTri.current, false);
      guiRef.current();
    };
  }, [boDem]);

  const batDauPhat = () => {
    const v = video.current;
    if (!v) return;
    if (!daTiepTuc.current && tiepTuc.current > 0) {
      daTiepTuc.current = true;
      v.currentTime = tiepTuc.current;
    }
    setDangTai(true);
    void v.play().catch(() => setDangTai(false));
  };

  return (
    <div className="absolute inset-0">
      <video
        ref={video}
        className="absolute inset-0 size-full bg-black object-contain"
        controls={batDau}
        playsInline
        preload="metadata"
        controlsList="nodownload noplaybackrate"
        disablePictureInPicture
      />
      {/* Trước lần phát đầu: ảnh tĩnh của bài + một nút. Một khung đen với
          nút phát nhỏ của hệ thống trông như video tải hỏng. */}
      {!batDau ? (
        <button
          type="button"
          onClick={batDauPhat}
          aria-label="Phát bài tập"
          className="absolute inset-0 flex flex-col items-center justify-center gap-[10px]"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={anhMux(playbackId)} alt="" className="absolute inset-0 size-full object-cover" />
          <span className="relative grid size-[64px] place-items-center rounded-full" style={{ background: "rgba(0,0,0,0.55)" }}>
            {dangTai ? (
              <span className="size-[22px] animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <Icon name="play" size={26} color="#fff" />
            )}
          </span>
          {dangTai ? <span className="relative text-[14px] leading-[19px] text-white">Đang tải video…</span> : null}
        </button>
      ) : null}
    </div>
  );
}
