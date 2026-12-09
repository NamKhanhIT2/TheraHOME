/* Khung xương khi đang đọc D1: cùng hình với skeleton của roadmap.tsx
 * (một khối 54px, hai giai đoạn × ba hàng ngày). (09/12/2026) */
function Khoi({ w, h, r = 8 }: { w: string | number; h: number; r?: number }) {
  return <span className="block animate-pulse" style={{ width: w, height: h, borderRadius: r, background: "rgba(255,255,255,0.06)" }} />;
}

export default function DangTai() {
  return (
    <div className="min-h-svh">
      <div aria-hidden className="troi-lotrinh fixed inset-0" />
      <div className="an-toan-tren relative mx-auto w-full max-w-[34rem] px-[14px]">
        <div className="px-[6px] pt-[10px] pb-[6px]">
          <h1 className="text-[30px] font-bold leading-[36px] tracking-[-0.6px] text-white">Lộ trình</h1>
        </div>
        <div className="flex flex-col gap-[22px] pt-[4px]">
          <Khoi w="100%" h={54} r={16} />
          {[0, 1].map((g) => (
            <div key={g} className="flex flex-col gap-[16px]">
              <Khoi w="64%" h={15} />
              {[0, 1, 2].map((d) => (
                <div key={d} className="flex items-center gap-[14px]">
                  <Khoi w={40} h={40} r={20} />
                  <Khoi w="46%" h={14} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
