"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** = ExpandableText của app (src/components/community/ExpandableText.tsx):
 * cắt ở `soDong` dòng, có "Xem thêm"/"Thu gọn" chỉ khi chữ thật sự dài hơn.
 * Web đo bằng scrollHeight thay cho lượt vẽ ẩn của RN. (09/12/2026) */
export function ChuMoRong({ chu, soDong, mauNut, className, style }: {
  chu: string;
  soDong: number;
  mauNut: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [mo, setMo] = useState(false);
  const [dai, setDai] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !mo) setDai(el.scrollHeight > el.clientHeight + 1);
  }, [chu, mo]);

  const kep: React.CSSProperties = mo
    ? {}
    : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: soDong, overflow: "hidden" };

  return (
    <div>
      <p ref={ref} className={className} style={{ ...style, ...kep }}>
        {chu}
      </p>
      {dai ? (
        <button type="button" onClick={() => setMo((v) => !v)} className={className} style={{ ...style, color: mauNut, fontWeight: 600, marginTop: 2 }}>
          {mo ? "Thu gọn" : "Xem thêm"}
        </button>
      ) : null}
    </div>
  );
}
