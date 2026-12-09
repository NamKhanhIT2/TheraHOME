"use client";

/* Đọc lộ trình hỏng: "Chưa thể tải lộ trình" + Thử lại, như roadmap.tsx.
 * (09/12/2026) */
export default function LoiLoTrinh({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="min-h-svh">
      <div aria-hidden className="troi-lotrinh fixed inset-0" />
      <div className="an-toan-tren relative mx-auto w-full max-w-[34rem] px-[14px]">
        <div className="px-[6px] pt-[10px] pb-[6px]">
          <h1 className="text-[30px] font-bold leading-[36px] tracking-[-0.6px] text-white">Lộ trình</h1>
        </div>
        <div className="flex flex-col items-center px-[20px] py-[54px]">
          <h2 className="text-center text-[18px] font-semibold leading-[24px] text-white">Chưa thể tải lộ trình</h2>
          <p className="mt-[6px] text-center text-[14px] leading-[20px]" style={{ color: "rgba(255,255,255,0.65)" }}>
            Vui lòng kiểm tra kết nối mạng rồi thử lại.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-[16px] min-w-[132px] rounded-[14px] px-[20px] py-[15px] text-[16px] font-semibold text-white active:opacity-85"
            style={{ background: "#007FD9" }}
          >
            Thử lại
          </button>
        </div>
      </div>
    </div>
  );
}
