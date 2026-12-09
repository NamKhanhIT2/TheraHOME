/* Kiểu dữ liệu + cách tính giá của tab Cửa hàng. Dịch từ app:
 *   src/hooks/useStore.ts (StoreItemRow, StoreCampaign, campaignProducts)
 *   src/lib/storePricing.ts (storePrice, itemPrice, formatStorePrice)
 *   app/(tabs)/store.tsx (bundledImage)
 * Dùng được cả ở server lẫn client nên không import "server-only".
 * Giá ở đây chỉ để HIỂN THỊ, đúng như app: máy chủ mới là nơi tính tiền. (09/12/2026) */

export type ThiTruong = "VN" | "US" | "MALAY";

/** = StoreItemRow của app. */
export type MonHang = {
  id: string;
  ten: string;
  moTa: string;
  /** price_text: chuỗi hiển thị ("1.690.000đ"), cũng là giá niêm yết. */
  giaChu: string;
  giamPhanTram: number;
  /** external_link: link giỏ hàng Shopify của món, có thể null. */
  linkMua: string | null;
  anh: string | null;
  /** Món trong store_items mà nó được bán dưới tên đó (món chiến dịch → món gốc). */
  idGoc: string;
  chienDichId: string | null;
  giaChienDich: number | null;
  nhanChienDich: string | null;
};

/** Một trang của pager: món + tên danh mục làm dòng phụ dưới tên. */
export type TrangSanPham = { mon: MonHang; tenDanhMuc: string };

export type MucChienDich = { itemId: string; gia: number; nhan: string; tag: string | null };

export type ChienDich = {
  id: string;
  nhanGia: string;
  muc: MucChienDich[];
  eyebrow: string | null;
  tieuDe: string;
  noiDung: string | null;
  ghiChu: string | null;
  cta: string;
  anh: string | null;
  /** Các món riêng của chiến dịch (giá chiến dịch), chỉ đặt được qua popup. */
  sanPham: MonHang[];
};

/** = campaignProductId của app. */
export function idMonChienDich(chienDichId: string, itemId: string) {
  return `${chienDichId}:${itemId}`;
}

/* ---------- giá ----------------------------------------------------------- */

export type Gia = {
  goc: number;
  sauGiam: number;
  tietKiem: number;
  phanTram: number;
  /** Nhãn chiến dịch ("Quà Tết") nếu giá này là giá chiến dịch. */
  nhanChienDich: string | null;
};

/** = storePrice + itemPrice. price_text chỉ có chữ số là giá (đơn vị nguyên). */
export function giaMon(m: Pick<MonHang, "giaChu" | "giamPhanTram" | "giaChienDich" | "nhanChienDich">): Gia | null {
  const so = m.giaChu.replace(/\D/g, "");
  if (!so) return null;
  const goc = Number(so);
  if (!Number.isFinite(goc) || goc <= 0) return null;
  const giam = Math.min(100, Math.max(0, m.giamPhanTram));
  const sauGiam = Math.round(goc * (1 - giam / 100) * 100) / 100;
  const sale = m.giaChienDich;
  // Giá chiến dịch thiếu, bằng 0 hoặc không thấp hơn giá niêm yết thì bỏ qua (như app).
  if (sale != null && Number.isFinite(sale) && sale > 0 && sale < goc) {
    return { goc, sauGiam: sale, tietKiem: goc - sale, phanTram: Math.round(((goc - sale) / goc) * 100), nhanChienDich: m.nhanChienDich ?? "" };
  }
  return { goc, sauGiam, tietKiem: goc - sauGiam, phanTram: Math.min(100, Math.max(0, Math.round(m.giamPhanTram))), nhanChienDich: null };
}

/** = formatStorePrice. */
export function dinhDangGia(so: number, tt: ThiTruong): string {
  if (tt === "VN") return `${Math.round(so).toLocaleString("vi-VN")}đ`;
  if (tt === "MALAY") return `RM ${so.toLocaleString("ms-MY", { maximumFractionDigits: 2 })}`;
  return `$${so.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/* ---------- ảnh kèm app --------------------------------------------------- */

/** = bundledImage của store.tsx: món không có image_url thì dùng ảnh app mang sẵn
 * (đã chép sang public/cua-hang/ và nén webp). */
export function anhKem(m: Pick<MonHang, "id" | "ten">): string | null {
  const ten = m.ten.toLocaleLowerCase("vi");
  if (m.id === "item-1789442043284-vn" || ten.includes("combo")) return "/cua-hang/combo-theraneck.webp";
  if (m.id === "neck-plus") return "/cua-hang/theraneck-plus.webp";
  if (m.id === "item-1789440963558-vn") return "/cua-hang/ergonomic-pillow.webp";
  if (m.id === "vinh-gia-heat-patch-vn") return "/cua-hang/vinh-gia-heat-patch.webp";
  if (ten.includes("gối") || ten.includes("pillow")) return "/cua-hang/ergonomic-pillow.webp";
  if (ten.includes("miếng dán") || ten.includes("heat patch")) return "/cua-hang/vinh-gia-heat-patch.webp";
  if (ten.includes("theraneck")) return "/cua-hang/theraneck-plus.webp";
  return null;
}

/* ---------- màu (storeColors + homeGlassColors của app) -------------------- */

export const MAU = {
  panel: "#0C131A",
  panelText: "#FFFFFF",
  panelMuted: "rgba(255,255,255,0.62)",
  panelFaint: "rgba(255,255,255,0.38)",
  panelTrack: "#1B2630",
  panelAction: "#2F8FFF",
  panelAccent: "#5FB8F5",
  text: "#15161A",
  textFaint: "#A0A4AE",
  action: "#5E6C8D",
  chip: "#FFFFFF",
  dot: "#D7D7D9",
  dotActive: "#141414",
  campaignRed: "#C62A3A",
  campaignGold: "#F1D08A",
  campaignScrim: "rgba(4,8,12,0.74)",
  campaignChip: "rgba(12,19,26,0.58)",
  // homeGlassColors (sheet giỏ hàng / đặt hàng)
  gSurfaceNav: "#111920",
  gSurfaceNavActive: "#091118",
  gSurfaceAction: "#19283A",
  gHairline: "rgba(255,255,255,0.12)",
  gHairlineNav: "rgba(255,255,255,0.14)",
  gText: "#FFFFFF",
  gSoft: "rgba(255,255,255,0.85)",
  gMuted: "rgba(255,255,255,0.65)",
  gFaint: "rgba(255,255,255,0.55)",
  gTick: "#2F8FFF",
  gAccent: "#5FB8F5",
  // lightColors (theme mặc định của app)
  overlayScrim: "rgba(22,33,58,0.45)",
  success: "#34C759",
  successTint: "#E7F9EC",
  error: "#FF4D4F",
} as const;
