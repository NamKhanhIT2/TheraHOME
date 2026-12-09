/* Reveal / FadeGroup của app (TheraHOME-APP/src/components/home/ScrollFade.tsx).
 *
 * Mỗi HÀNG (không phải cả thẻ) mờ dần theo vị trí TÂM của nó trong khung
 * nhìn: hiện giữa 1.02 → 0.76, ẩn giữa 0.34 → 0.10, kèm nhấc 36 → 0 → −24px
 * và scale 0.94 → 1 (quy tắc 6). Ở đây chỉ đánh dấu hàng; vòng rAF của
 * HomeV3 đọc vị trí và ghi opacity/transform — một bộ lắng nghe cho cả màn
 * thay vì mỗi hàng một. (09/12/2026) */
export function Reveal({
  children,
  className,
  style,
  arrive = true,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  /** Nhấc lên khi xuất hiện. Tắt cho trục/nhãn của biểu đồ, như app. */
  arrive?: boolean;
}) {
  return (
    <div data-rv={arrive ? "1" : "0"} className={className} style={style}>
      {children}
    </div>
  );
}
