"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";

/** = BackBar tone glass/violet (src/components/ui/BackBar.tsx): nút tròn 42
 * nền surfaceRaised + tiêu đề h2. Không có lịch sử (mở thẳng link) thì về
 * `ve` thay vì đứng im. (09/12/2026) */
export function ThanhQuayLai({ ve, tieuDe, phai }: { ve: string; tieuDe?: React.ReactNode; phai?: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-3 px-5 pt-3 pb-0.5">
      <button
        type="button"
        aria-label="Quay lại"
        onClick={() => (window.history.length > 1 ? router.back() : router.push(ve))}
        className="grid size-[42px] shrink-0 place-items-center rounded-full active:opacity-55"
        style={{ background: "rgba(255,255,255,0.06)" }}
      >
        <Icon name="chevron-left" size={23} color="#fff" strokeWidth={2.2} />
      </button>
      {typeof tieuDe === "string" ? (
        <h1 className="min-w-0 flex-1 truncate text-[18px] leading-[24px] font-semibold">{tieuDe}</h1>
      ) : tieuDe ? (
        <div className="min-w-0 flex-1">{tieuDe}</div>
      ) : (
        <div className="flex-1" />
      )}
      {phai ? <div className="shrink-0">{phai}</div> : null}
    </div>
  );
}
