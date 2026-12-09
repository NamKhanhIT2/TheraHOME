import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { layCuaHang, layHoSo, layThiTruong } from "@/lib/du-lieu";
import { CuaHang } from "@/components/cua-hang/CuaHang";
import { idMonChienDich, type ChienDich, type MonHang, type MucChienDich, type TrangSanPham } from "@/components/cua-hang/gia";

export const metadata: Metadata = { title: "Cửa hàng · TheraHOME" };

/* Tab Cửa hàng. Dịch từ TheraHOME-APP/app/(tabs)/store.tsx + src/hooks/useStore.ts.
 * Server đọc D1 một lượt (danh mục, món, chiến dịch đã lọc theo thị trường qua
 * cột `nhom` = market), dựng sẵn danh sách trang và món chiến dịch như
 * fetchStoreCatalog của app, rồi đưa xuống phần client. (09/12/2026) */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dong = Record<string, any>;

function thanhMon(i: Dong): MonHang {
  return {
    id: String(i.id),
    ten: String(i.name ?? ""),
    moTa: String(i.description ?? ""),
    giaChu: String(i.price_text ?? ""),
    giamPhanTram: Number(i.discount_percent) || 0,
    linkMua: typeof i.external_link === "string" && i.external_link.trim() ? i.external_link : null,
    anh: typeof i.image_url === "string" && i.image_url ? i.image_url : null,
    idGoc: String(i.id),
    chienDichId: null,
    giaChienDich: null,
    nhanChienDich: null,
  };
}

/** = campaignItems: mục hỏng (thiếu item_id, giá ≤ 0) bị bỏ. */
function mucChienDich(raw: unknown): MucChienDich[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((e) => {
    if (!e || typeof e !== "object") return [];
    const r = e as Dong;
    const itemId = typeof r.item_id === "string" ? r.item_id : null;
    const gia = typeof r.price === "number" ? r.price : Number(r.price);
    if (!itemId || !Number.isFinite(gia) || gia <= 0) return [];
    return [{ itemId, gia, nhan: typeof r.label === "string" ? r.label : "", tag: typeof r.tag === "string" && r.tag.trim() ? r.tag : null }];
  });
}

export default async function TrangCuaHang() {
  const nd = await batBuocDangNhap();
  const tt = await layThiTruong(nd.id);

  let trang: TrangSanPham[] = [];
  let chienDich: ChienDich | null = null;
  let loi = false;
  let hoSo: Dong | null = null;
  try {
    const [cuaHang, hs] = await Promise.all([layCuaHang(tt), layHoSo(nd.id)]);
    const { danhMuc, mon, chienDich: cd } = cuaHang;
    hoSo = hs;
    // Thứ tự như app: theo danh mục (sort_order), trong mỗi danh mục theo món (sort_order).
    trang = danhMuc.flatMap((c) =>
      mon.filter((i) => i.category_id === c.id).map((i) => ({ mon: thanhMon(i), tenDanhMuc: String(c.title ?? "") })),
    );
    if (cd) {
      const muc = mucChienDich(cd.items);
      const theoId = new Map(trang.map((p) => [p.mon.id, p.mon]));
      // = campaignProducts: món chiến dịch dựng từ món gốc, tên "Quà Tết · <nhãn>".
      const sanPham = muc.flatMap((e) => {
        const goc = theoId.get(e.itemId);
        if (!goc) return [];
        return [{
          ...goc,
          id: idMonChienDich(String(cd.id), goc.id),
          idGoc: goc.id,
          chienDichId: String(cd.id),
          ten: `${cd.price_label} · ${e.nhan || goc.ten}`,
          giaChienDich: e.gia,
          nhanChienDich: String(cd.price_label ?? ""),
        }];
      });
      // Chiến dịch không món nào có trong danh mục = không có chiến dịch.
      if (muc.length > 0 && sanPham.length > 0) {
        chienDich = {
          id: String(cd.id),
          nhanGia: String(cd.price_label ?? ""),
          muc,
          eyebrow: cd.popup_eyebrow ?? null,
          tieuDe: String(cd.popup_title ?? ""),
          noiDung: cd.popup_body ?? null,
          ghiChu: cd.popup_note ?? null,
          cta: String(cd.popup_cta ?? ""),
          anh: cd.popup_image_url ?? null,
          sanPham,
        };
      }
    }
  } catch {
    loi = true;
  }

  return (
    <CuaHang
      thiTruong={tt}
      trang={trang}
      chienDich={chienDich}
      loi={loi}
      tenBanDau={typeof hoSo?.full_name === "string" ? hoSo.full_name.trim() : ""}
      soDienThoaiBanDau={typeof hoSo?.phone === "string" ? hoSo.phone.trim() : ""}
    />
  );
}
