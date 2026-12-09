"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import { TroLy } from "./TroLy";

/** Thanh tab nổi dùng chung cho cả 4 tab (HomeGlassNav của app): viên
 * thuốc neumorphic, 4 icon không chữ, tab đang mở là một cái giếng lún
 * xuống, mascot đứng ngoài bên phải. (09/12/2026) */
const MUC = [
  { href: "/", icon: "home", nhan: "Trang chủ" },
  { href: "/lo-trinh", icon: "calendar", nhan: "Lộ trình" },
  { href: "/cua-hang", icon: "shopping-cart", nhan: "Cửa hàng" },
  { href: "/cong-dong", icon: "users-round", nhan: "Cộng đồng" },
];

export function ThanhTab() {
  const duong = usePathname();
  const dangMo = (href: string) => (href === "/" ? duong === "/" : duong.startsWith(href));
  // Như app: thanh tab chỉ có ở 4 màn gốc. Ngày, chi tiết bài, Hồ sơ,
  // Thông báo là màn chồng lên (stack) nên không có nó.
  // Khi không có thanh tab, --nav-cao (khoảng các màn chừa ra cho nó) chỉ
  // còn bằng mép an toàn của máy — ô bình luận, toast… tự hạ xuống đáy.
  if (!MUC.some((m) => m.href === duong)) {
    return <style>{`:root{--nav-cao:max(12px, env(safe-area-inset-bottom))}`}</style>;
  }
  return (
    <nav
      className="fixed inset-x-0 z-30 mx-auto flex max-w-[34rem] items-center gap-2.5 px-3.5"
      style={{ bottom: "var(--nav-day)" }}
      aria-label="Điều hướng chính"
    >
      <div className="noi-nen flex flex-1 rounded-full p-[5px]" role="tablist">
        {MUC.map((m) => {
          const sang = dangMo(m.href);
          return (
            <Link
              key={m.href}
              href={m.href}
              role="tab"
              aria-selected={sang}
              aria-label={m.nhan}
              className="relative grid h-[50px] flex-1 place-items-center transition-transform active:scale-[0.97]"
            >
              <span className={`gieng absolute h-11 w-[58px] rounded-[18px] transition-opacity duration-200 ${sang ? "opacity-100" : "opacity-0"}`} />
              <Icon name={m.icon} size={26} strokeWidth={sang ? 2 : 1.8} color={sang ? "#55BDF5" : "#7A8C9E"} className="relative transition-colors duration-200" />
            </Link>
          );
        })}
      </div>
      <TroLy />
    </nav>
  );
}
