// "Voucher" — the console side of gift vouchers
// (TheraHOME-APP/supabase/migrations/202612102330_gift_vouchers.sql).
//
// A round is a code worth an amount or a percentage off, valid for a window,
// given to one group of customers and announced by an inbox notification +
// push. The customer types or taps the code in the app's order form; it works
// on every product (Quà Tết included) or only on the products chosen for it
// (`itemIds`, 202612110100), one voucher per order.
//
// Everything goes through the staff_* RPCs (admin only). A round can be
// edited or deleted only until it is sent; after that only the on/off switch
// changes it, so customers keep the voucher they were told about.
import { supabase } from "./supabase";

export type VoucherMarket = "VN" | "US" | "MALAY";
export type VoucherAudience = "all" | "unactivated" | "activated" | "never_ordered" | "contacts" | "on_activation";
export type VoucherDiscountType = "amount" | "percent";
export type VoucherStatus = "draft" | "scheduled" | "processing" | "sent";
export type VoucherDestination = "store" | "home" | "roadmap" | "community";

export const VOUCHER_MARKETS: Array<[VoucherMarket, string]> = [
  ["VN", "Việt Nam"],
  ["US", "Quốc tế (US)"],
  ["MALAY", "Malaysia"],
];

export const VOUCHER_AUDIENCES: Array<[VoucherAudience, string]> = [
  ["all", "Tất cả khách"],
  ["unactivated", "Chưa kích hoạt app (chưa có máy)"],
  ["activated", "Đã kích hoạt (chủ máy)"],
  ["never_ordered", "Chưa từng đặt hàng trong app"],
  ["contacts", "Danh sách SĐT / email cụ thể"],
  // Granted by the database the moment a customer activates their first
  // device, while the round is live (202612110200); sending it grants nobody.
  ["on_activation", "Tặng khi khách kích hoạt máy"],
];

export const VOUCHER_DESTINATIONS: Array<[VoucherDestination, string]> = [
  ["store", "Cửa hàng"],
  ["home", "Trang chủ"],
  ["roadmap", "Lộ trình"],
  ["community", "Cộng đồng"],
];

export interface VoucherCampaign {
  id: string;
  code: string;
  name: string;
  market: VoucherMarket;
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscount: number | null;
  startsAt: string;
  expiresAt: string;
  audience: VoucherAudience;
  audienceProductId: string | null;
  audienceContacts: string[];
  /** Catalog items (store_items.id) the code works on; empty = every product. */
  itemIds: string[];
  title: string;
  body: string;
  titleEn: string | null;
  bodyEn: string | null;
  titleMs: string | null;
  bodyMs: string | null;
  destination: VoucherDestination;
  sendAt: string | null;
  status: VoucherStatus;
  sentAt: string | null;
  recipientCount: number | null;
  enabled: boolean;
  createdAt: string;
  granted: number;
  used: number;
  discountTotal: number;
  orderTotal: number;
}

export interface VoucherDraft {
  id?: string;
  code: string;
  name: string;
  market: VoucherMarket;
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscount: number | null;
  startsAt: string;
  expiresAt: string;
  audience: VoucherAudience;
  audienceProductId: string | null;
  audienceContacts: string[];
  itemIds: string[];
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
  titleMs: string;
  bodyMs: string;
  destination: VoucherDestination;
  /** null keeps it a draft; a time schedules it for the 5-minute cron. */
  sendAt: string | null;
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function parseCampaign(raw: Record<string, unknown>): VoucherCampaign {
  return {
    id: String(raw.id),
    code: String(raw.code ?? ""),
    name: String(raw.name ?? ""),
    market: (raw.market as VoucherMarket) ?? "VN",
    discountType: raw.discount_type === "percent" ? "percent" : "amount",
    discountValue: num(raw.discount_value),
    maxDiscount: raw.max_discount == null ? null : num(raw.max_discount),
    startsAt: String(raw.starts_at ?? ""),
    expiresAt: String(raw.expires_at ?? ""),
    audience: (raw.audience as VoucherAudience) ?? "all",
    audienceProductId: str(raw.audience_product_id),
    audienceContacts: Array.isArray(raw.audience_contacts) ? (raw.audience_contacts as string[]) : [],
    itemIds: Array.isArray(raw.item_ids) ? (raw.item_ids as unknown[]).filter((id): id is string => typeof id === "string") : [],
    title: String(raw.title ?? ""),
    body: String(raw.body ?? ""),
    titleEn: str(raw.title_en),
    bodyEn: str(raw.body_en),
    titleMs: str(raw.title_ms),
    bodyMs: str(raw.body_ms),
    destination: (raw.destination as VoucherDestination) ?? "store",
    sendAt: str(raw.send_at),
    status: (raw.status as VoucherStatus) ?? "draft",
    sentAt: str(raw.sent_at),
    recipientCount: raw.recipient_count == null ? null : num(raw.recipient_count),
    enabled: raw.enabled !== false,
    createdAt: String(raw.created_at ?? ""),
    granted: num(raw.granted),
    used: num(raw.used),
    discountTotal: num(raw.discount_total),
    orderTotal: num(raw.order_total),
  };
}

function payload(draft: VoucherDraft) {
  return {
    id: draft.id ?? null,
    code: draft.code,
    name: draft.name,
    market: draft.market,
    discount_type: draft.discountType,
    discount_value: draft.discountValue,
    max_discount: draft.discountType === "percent" ? draft.maxDiscount : null,
    starts_at: draft.startsAt,
    expires_at: draft.expiresAt,
    audience: draft.audience,
    audience_product_id: draft.audience === "activated" ? draft.audienceProductId : null,
    audience_contacts: draft.audience === "contacts" ? draft.audienceContacts : [],
    item_ids: draft.itemIds,
    title: draft.title,
    body: draft.body,
    title_en: draft.titleEn,
    body_en: draft.bodyEn,
    title_ms: draft.titleMs,
    body_ms: draft.bodyMs,
    destination: draft.destination,
    send_at: draft.sendAt,
  };
}

const ERRORS: Record<string, string> = {
  voucher_admin_only: "Chỉ Admin được quản lý voucher",
  voucher_not_found: "Không tìm thấy đợt voucher này",
  voucher_already_sent: "Đợt này đã gửi, chỉ còn bật/tắt được",
  invalid_code: "Mã voucher gồm 4–20 chữ in hoa hoặc số, không dấu, không khoảng trắng",
  code_taken: "Mã này đã được dùng cho một đợt khác",
  invalid_name: "Hãy đặt tên đợt (tối đa 80 ký tự)",
  invalid_market: "Thị trường không hợp lệ",
  invalid_discount: "Mức giảm không hợp lệ (phần trăm từ 1 đến 100)",
  invalid_window: "Ngày hết hạn phải sau ngày bắt đầu và sau hiện tại",
  invalid_audience: "Hãy chọn nhóm khách nhận",
  invalid_contacts: "Hãy nhập danh sách SĐT/email (tối đa 2.000 dòng)",
  invalid_copy: "Hãy nhập tiêu đề và nội dung thông báo tiếng Việt",
  invalid_send_at: "Thời điểm gửi phải trước ngày hết hạn",
  invalid_items: "Sản phẩm đã chọn không thuộc thị trường của voucher (hoặc đã bị xóa)",
};

export function voucherErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
  const key = Object.keys(ERRORS).find((code) => message.includes(code));
  return key ? ERRORS[key] : "Không thể lưu voucher";
}

export async function fetchVoucherCampaigns(): Promise<VoucherCampaign[]> {
  const { data, error } = await supabase.rpc("staff_voucher_campaigns");
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map((row) => parseCampaign(row as Record<string, unknown>));
}

export async function previewVoucherAudience(draft: Pick<VoucherDraft, "market" | "audience" | "audienceProductId" | "audienceContacts">): Promise<number> {
  const { data, error } = await supabase.rpc("staff_preview_voucher_audience", {
    p: {
      market: draft.market,
      audience: draft.audience,
      audience_product_id: draft.audience === "activated" ? draft.audienceProductId : null,
      audience_contacts: draft.audience === "contacts" ? draft.audienceContacts : [],
    },
  });
  if (error) throw error;
  return num(data);
}

export async function saveVoucherCampaign(draft: VoucherDraft): Promise<void> {
  const { error } = await supabase.rpc("staff_save_voucher_campaign", { p: payload(draft) });
  if (error) throw error;
}

export async function setVoucherCampaignEnabled(id: string, enabled: boolean): Promise<void> {
  const { error } = await supabase.rpc("staff_set_voucher_campaign_enabled", { p_id: id, p_enabled: enabled });
  if (error) throw error;
}

export async function deleteVoucherCampaign(id: string): Promise<void> {
  const { error } = await supabase.rpc("staff_delete_voucher_campaign", { p_id: id });
  if (error) throw error;
}

/** One phone/email per line (commas and semicolons also split). */
export function parseContactList(text: string): string[] {
  return [...new Set(text.split(/[\n,;]+/).map((line) => line.trim()).filter(Boolean))];
}

/** "−50.000đ", "−10%", "−10% (tối đa 100.000đ)". */
export function describeDiscount(campaign: Pick<VoucherCampaign, "discountType" | "discountValue" | "maxDiscount" | "market">): string {
  const money = (value: number) => campaign.market === "VN"
    ? `${Math.round(value).toLocaleString("vi-VN")}đ`
    : `${campaign.market === "MALAY" ? "RM" : "$"}${value.toFixed(2)}`;
  if (campaign.discountType === "amount") return `−${money(campaign.discountValue)}`;
  return campaign.maxDiscount != null
    ? `−${campaign.discountValue}% (tối đa ${money(campaign.maxDiscount)})`
    : `−${campaign.discountValue}%`;
}

/** The roadmap products, for "Đã kích hoạt" narrowed to one device. */
export async function fetchVoucherProducts(): Promise<Array<{ id: string; name: string }>> {
  const { data, error } = await supabase.from("products").select("id, name").order("id");
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? row.id) }));
}

export interface VoucherStoreItem {
  id: string;
  name: string;
  market: VoucherMarket;
}

/** The catalog, for "Áp dụng cho sản phẩm" — every market; the form shows
 * the voucher's own. */
export async function fetchVoucherStoreItems(): Promise<VoucherStoreItem[]> {
  const { data, error } = await supabase.from("store_items").select("id, name, market").order("sort_order");
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? row.id), market: (row.market as VoucherMarket) ?? "VN" }));
}
