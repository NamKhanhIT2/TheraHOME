"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

/* Khung YouTube của màn Ngày (react-native-youtube-iframe bên app).
 *
 * App đánh dấu xong ngày khi trình phát báo "playing". Trên web nghe đúng
 * tín hiệu đó qua postMessage của iframe (enablejsapi=1): gửi "listening"
 * cho iframe, nó gửi lại onReady / onStateChange / infoDelivery /
 * onError. Không nạp script iframe_api của YouTube. (09/12/2026) */

const NGUON = "https://www.youtube-nocookie.com";
const khongDoi = () => () => {};

export function PhatYoutube({ videoId, onPhat, onLoi }: { videoId: string; onPhat: () => void; onLoi: () => void }) {
  const khung = useRef<HTMLIFrameElement>(null);
  // origin chỉ biết ở trình duyệt (null lúc dựng trên máy chủ); dựng iframe
  // sau khi gắn — app cũng chờ hết hiệu ứng chuyển màn mới dựng WebView.
  const goc = useSyncExternalStore(
    khongDoi,
    () => window.location.origin,
    () => null,
  );
  const [sanSang, setSanSang] = useState(false);
  const cb = useRef({ onPhat, onLoi });
  useLayoutEffect(() => {
    cb.current = { onPhat, onLoi };
  });

  useEffect(() => {
    let daNghe = false;
    const nhan = (e: MessageEvent) => {
      if (e.origin !== NGUON || e.source !== khung.current?.contentWindow) return;
      let d: { event?: string; info?: unknown } | null = null;
      try {
        d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (!d?.event) return;
      daNghe = true;
      if (d.event === "onReady" || d.event === "initialDelivery") setSanSang(true);
      const trangThai =
        d.event === "onStateChange" ? d.info : d.event === "infoDelivery" ? (d.info as { playerState?: number } | null)?.playerState : undefined;
      if (trangThai === 1) cb.current.onPhat();
      if (d.event === "onError") cb.current.onLoi();
    };
    window.addEventListener("message", nhan);
    // Iframe có thể chưa sẵn sàng nghe ở lần gửi đầu: gửi lại vài lần.
    let lan = 0;
    const hen = setInterval(() => {
      if (daNghe || lan++ > 20) return clearInterval(hen);
      khung.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: videoId, channel: "widget" }), NGUON);
    }, 400);
    return () => {
      clearInterval(hen);
      window.removeEventListener("message", nhan);
    };
  }, [videoId, goc]);

  if (!goc) return <DangTai />;
  const src = `${NGUON}/embed/${encodeURIComponent(videoId)}?enablejsapi=1&playsinline=1&controls=1&rel=0&hl=vi&cc_lang_pref=vi&origin=${encodeURIComponent(goc)}`;
  return (
    <>
      <iframe
        ref={khung}
        key={videoId}
        src={src}
        title="Video bài tập"
        className="absolute inset-0 size-full border-0"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        onLoad={() => setTimeout(() => setSanSang(true), 600)}
      />
      {!sanSang ? (
        <div className="absolute inset-0" style={{ background: "#141c24" }}>
          <DangTai />
        </div>
      ) : null}
    </>
  );
}

export function DangTai({ chu = "Đang tải video…" }: { chu?: string }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-[10px] p-[20px]">
      <span className="size-[22px] animate-spin rounded-full border-2 border-[#2F8FFF]/30 border-t-[#2F8FFF]" />
      <span className="text-center text-[14px] leading-[19px]" style={{ color: "rgba(255,255,255,0.65)" }}>
        {chu}
      </span>
    </div>
  );
}
