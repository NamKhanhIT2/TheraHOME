// "Popup quà tặng" — the console side of `store_campaigns`
// (TheraHOME-APP/supabase/migrations/202612081300_* and 202612101000_*).
//
// A campaign is a fixed price on chosen store items for a window, plus the
// popup that announces it in the app. Staff read and write it ONLY through
// the staff_* RPCs: the table's own SELECT policy hides switched-off rows from
// everyone (so a switched-off campaign disappears from staff phones too), and
// it has no write policy at all.
//
// What reaches the app at once vs. what needs an app update is spelled out in
// the migration header: copy, picture, items, prices, dates and the on/off
// switch are read by every build from 1.0.7 on; the four placement fields are
// read only by builds/updates made after 2026-12-10.
import { supabase } from "./supabase";

export type CampaignMarket = "VN" | "US" | "MALAY";

export const CAMPAIGN_MARKETS: Array<[CampaignMarket, string]> = [
  ["VN", "Việt Nam"],
  ["US", "Quốc tế (US)"],
  ["MALAY", "Malaysia"],
];

export interface CampaignItemDraft {
  itemId: string;
  /** Whole units of the market's currency (790000 = 790.000đ). The price
   * for members — customers who have activated a device in the app. */
  price: number;
  /** The same campaign's price for customers who have NOT activated a
   * device (202612102300); 0 = the member price for everyone. */
  nonMemberPrice: number;
  /** The name the popup tile shows; empty = the catalog item's name. */
  label: string;
  /** The small ribbon over the tile ("Quà trọn bộ"); empty = none. */
  tag: string;
}

export interface StoreCampaignAdmin {
  id: string;
  market: CampaignMarket;
  startsAt: string;
  endsAt: string;
  priceLabel: string;
  items: CampaignItemDraft[];
  eyebrow: string;
  title: string;
  body: string;
  note: string;
  cta: string;
  /** Null = the picture bundled with the app (the Tết 2027 one). */
  imageUrl: string | null;
  enabled: boolean;
  showStorePopup: boolean;
  showStoreTag: boolean;
  showRoadmap: boolean;
  roadmapFromDay: number;
  updatedAt: string | null;
}

export interface CampaignCatalogItem {
  id: string;
  name: string;
  priceText: string;
  /** What place-app-order compares the campaign price against. */
  listPrice: number | null;
  imageUrl: string | null;
}

export type CampaignStatus = "off" | "scheduled" | "live" | "ended";

/** Same reading as place-app-order's `amountFrom`: every digit in the
 * display text. Kept identical on purpose — the server refuses a campaign
 * price that is not below THIS number. */
export function listPriceOf(priceText: string): number | null {
  const digits = priceText.replace(/\D/g, "");
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function formatCampaignPrice(amount: number, market: CampaignMarket): string {
  if (market === "VN") return `${Math.round(amount).toLocaleString("vi-VN")}đ`;
  if (market === "MALAY") return `RM ${amount.toLocaleString("ms-MY", { maximumFractionDigits: 2 })}`;
  return `$${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function campaignStatus(c: Pick<StoreCampaignAdmin, "enabled" | "startsAt" | "endsAt">, now = Date.now()): CampaignStatus {
  if (!c.enabled) return "off";
  if (now < new Date(c.startsAt).getTime()) return "scheduled";
  if (now >= new Date(c.endsAt).getTime()) return "ended";
  return "live";
}

/** The app shows ONE campaign per market: the live, switched-on one that
 * started last (useStore.ts orders by starts_at desc, limit 1). Returns the
 * ids that are live but hidden behind a newer one, so the console can say so. */
export function shadowedCampaignIds(campaigns: StoreCampaignAdmin[], now = Date.now()): Set<string> {
  const hidden = new Set<string>();
  for (const [market] of CAMPAIGN_MARKETS) {
    const live = campaigns
      .filter((c) => c.market === market && campaignStatus(c, now) === "live")
      .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
    live.slice(1).forEach((c) => hidden.add(c.id));
  }
  return hidden;
}

type CampaignRow = {
  id: string;
  market: string;
  starts_at: string;
  ends_at: string;
  price_label: string;
  items: unknown;
  popup_eyebrow: string | null;
  popup_title: string;
  popup_body: string | null;
  popup_note: string | null;
  popup_cta: string;
  popup_image_url: string | null;
  enabled: boolean;
  show_store_popup: boolean;
  show_store_tag: boolean;
  show_roadmap: boolean;
  roadmap_from_day: number;
  updated_at: string | null;
};

function itemsFrom(raw: unknown): CampaignItemDraft[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const e = entry as Record<string, unknown>;
    const itemId = typeof e.item_id === "string" ? e.item_id : "";
    const price = Number(e.price);
    if (!itemId || !Number.isFinite(price)) return [];
    const guest = Number(e.non_member_price);
    return [{
      itemId,
      price,
      nonMemberPrice: Number.isFinite(guest) && guest > 0 ? guest : 0,
      label: typeof e.label === "string" ? e.label : "",
      tag: typeof e.tag === "string" ? e.tag : "",
    }];
  });
}

function fromRow(row: CampaignRow): StoreCampaignAdmin {
  return {
    id: row.id,
    market: (row.market as CampaignMarket) ?? "VN",
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    priceLabel: row.price_label,
    items: itemsFrom(row.items),
    eyebrow: row.popup_eyebrow ?? "",
    title: row.popup_title,
    body: row.popup_body ?? "",
    note: row.popup_note ?? "",
    cta: row.popup_cta,
    imageUrl: row.popup_image_url,
    enabled: row.enabled,
    showStorePopup: row.show_store_popup,
    showStoreTag: row.show_store_tag,
    showRoadmap: row.show_roadmap,
    roadmapFromDay: row.roadmap_from_day,
    updatedAt: row.updated_at,
  };
}

export async function fetchStoreCampaignsAdmin(): Promise<StoreCampaignAdmin[]> {
  const { data, error } = await supabase.rpc("staff_store_campaigns");
  if (error) throw error;
  return ((data ?? []) as CampaignRow[]).map(fromRow);
}

export async function saveStoreCampaign(c: StoreCampaignAdmin): Promise<StoreCampaignAdmin> {
  const { data, error } = await supabase.rpc("staff_save_store_campaign", {
    p: {
      id: c.id,
      market: c.market,
      starts_at: c.startsAt,
      ends_at: c.endsAt,
      price_label: c.priceLabel,
      items: c.items.map((item) => ({
        item_id: item.itemId,
        price: item.price,
        non_member_price: item.nonMemberPrice > 0 ? item.nonMemberPrice : null,
        label: item.label,
        tag: item.tag,
      })),
      popup_eyebrow: c.eyebrow,
      popup_title: c.title,
      popup_body: c.body,
      popup_note: c.note,
      popup_cta: c.cta,
      popup_image_url: c.imageUrl ?? "",
      enabled: c.enabled,
      show_store_popup: c.showStorePopup,
      show_store_tag: c.showStoreTag,
      show_roadmap: c.showRoadmap,
      roadmap_from_day: c.roadmapFromDay,
    },
  });
  if (error) throw error;
  return fromRow(data as CampaignRow);
}

export async function setStoreCampaignEnabled(id: string, enabled: boolean): Promise<StoreCampaignAdmin> {
  const { data, error } = await supabase.rpc("staff_set_store_campaign_enabled", { p_id: id, p_enabled: enabled });
  if (error) throw error;
  return fromRow(data as CampaignRow);
}

export interface CampaignOrderStats {
  /** Orders not cancelled. */
  orders: number;
  /** Their total, in the market's currency. */
  revenue: number;
  cancelled: number;
}

/**
 * In-app orders placed at each campaign's price. app_orders has no campaign
 * id; place-app-order names a campaign order "<price label> · <item name>"
 * (and a catalog order by the item name alone), so an order belongs to the
 * campaign of the same market whose label it starts with and whose window
 * it was placed in. Two campaigns with the same label and overlapping
 * windows in one market would share their orders — the console never needs
 * that, and the shadow badge already flags it.
 */
export async function fetchCampaignOrderStats(campaigns: StoreCampaignAdmin[]): Promise<Map<string, CampaignOrderStats>> {
  const stats = new Map<string, CampaignOrderStats>();
  if (campaigns.length === 0) return stats;
  const earliest = campaigns.reduce((min, c) => (c.startsAt < min ? c.startsAt : min), campaigns[0].startsAt);
  const { data, error } = await supabase
    .from("app_orders")
    .select("product_name, market, total_amount, status, created_at")
    .gte("created_at", earliest)
    .like("product_name", "% · %")
    .limit(5000);
  if (error) throw error;
  for (const c of campaigns) stats.set(c.id, { orders: 0, revenue: 0, cancelled: 0 });
  for (const row of data ?? []) {
    const name = String(row.product_name ?? "");
    const at = new Date(String(row.created_at)).getTime();
    const owner = campaigns.find(
      (c) =>
        c.market === row.market &&
        name.startsWith(`${c.priceLabel} · `) &&
        at >= new Date(c.startsAt).getTime() &&
        at < new Date(c.endsAt).getTime(),
    );
    if (!owner) continue;
    const entry = stats.get(owner.id)!;
    if (row.status === "cancelled") entry.cancelled += 1;
    else {
      entry.orders += 1;
      entry.revenue += Number(row.total_amount) || 0;
    }
  }
  return stats;
}

export async function fetchCampaignCatalog(market: CampaignMarket): Promise<CampaignCatalogItem[]> {
  const { data, error } = await supabase
    .from("store_items")
    .select("id, name, price_text, image_url, sort_order")
    .eq("market", market)
    .order("sort_order");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    priceText: (row.price_text as string) ?? "",
    listPrice: listPriceOf((row.price_text as string) ?? ""),
    imageUrl: (row.image_url as string | null) ?? null,
  }));
}

/** The RPCs raise short codes (see the migration); say them in Vietnamese. */
export function campaignErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error);
  if (message.includes("store_campaign_staff_only")) return "Tài khoản này không có quyền quản lý popup quà tặng.";
  if (message.includes("invalid_campaign_id")) return "Mã chiến dịch chỉ gồm chữ thường, số và dấu gạch ngang (3–64 ký tự).";
  if (message.includes("invalid_window")) return "Ngày kết thúc phải sau ngày bắt đầu.";
  if (message.includes("invalid_price_label")) return "Hãy nhập tên ưu đãi (tối đa 40 ký tự).";
  if (message.includes("invalid_title")) return "Hãy nhập tiêu đề popup (tối đa 80 ký tự).";
  if (message.includes("invalid_cta")) return "Hãy nhập chữ trên nút (tối đa 30 ký tự).";
  if (message.includes("invalid_roadmap_day")) return "Ngày bắt đầu hiện ở Lộ trình phải từ 1 đến 60.";
  if (message.includes("invalid_items")) return "Cần 1–6 sản phẩm, mỗi sản phẩm chỉ chọn một lần.";
  if (message.includes("unknown_item")) return "Có sản phẩm không còn trong cửa hàng của thị trường này.";
  if (message.includes("invalid_non_member_price")) return "Giá cho khách chưa là thành viên phải lớn hơn 0, hoặc để trống.";
  if (message.includes("invalid_price")) return "Giá ưu đãi phải lớn hơn 0.";
  if (message.includes("image_too_large")) return "Ảnh quá lớn (tối đa 15 MB).";
  if (message.includes("invalid_image_type")) return "File này không phải ảnh.";
  if (message.includes("Could not find the function")) return "Database chưa có chức năng quản lý popup (chưa chạy migration 202612101000).";
  return message || "Có lỗi, thử lại sau.";
}
