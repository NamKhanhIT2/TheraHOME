// "Popup mở app" — the console side of `app_popups`
// (TheraHOME-APP/supabase/migrations/202612102100_app_popups.sql).
//
// The popup a customer is greeted with when they open the app: a poster
// (one picture, tapping it follows the link) or a card (picture, title,
// text, button). Staff read and write it ONLY through the staff_* RPCs; the
// table's own SELECT policy shows customers just the live rows.
//
// What the app does with a row is in TheraHOME-APP/src/lib/appPopups.ts and
// src/components/AppPopup.tsx: at most one per launch, on Home, chosen by
// market, audience, how often it repeats, then priority.
import { supabase } from "./supabase";

export type PopupMarket = "ALL" | "VN" | "US" | "MALAY";
export type PopupAudience = "all" | "activated" | "not_activated";
export type PopupLayout = "image" | "card";
export type PopupLinkKind = "none" | "screen" | "url";
export type PopupFrequency = "once" | "daily" | "every_open";

export const POPUP_MARKETS: Array<[PopupMarket, string]> = [
  ["VN", "Việt Nam"],
  ["US", "Quốc tế (US)"],
  ["MALAY", "Malaysia"],
  ["ALL", "Tất cả thị trường"],
];

export const POPUP_AUDIENCES: Array<[PopupAudience, string]> = [
  ["all", "Tất cả khách"],
  ["not_activated", "Khách CHƯA kích hoạt máy (chưa có lộ trình)"],
  ["activated", "Khách ĐÃ kích hoạt máy (đang có lộ trình)"],
];

export const POPUP_FREQUENCIES: Array<[PopupFrequency, string, string]> = [
  ["once", "Một lần", "Mỗi khách thấy 1 lần duy nhất"],
  ["daily", "Mỗi ngày 1 lần", "Lần đầu mở app mỗi ngày; khách có nút “Không hiện lại”"],
  ["every_open", "Mỗi lần mở app", "Mỗi lần mở lại app; khách có nút “Không hiện lại”"],
];

/** Must match SCREEN_ROUTES in TheraHOME-APP/src/lib/appPopups.ts and the
 * list in staff_save_app_popup. A key added here before the app knows it
 * opens nothing on that app (it never opens a wrong screen). */
export const POPUP_SCREENS: Array<[string, string]> = [
  ["store", "Tab Cửa hàng"],
  ["roadmap", "Tab Lộ trình"],
  ["community", "Tab Cộng đồng"],
  ["home", "Trang chủ (chỉ đóng popup)"],
  ["chat_ai", "Chat với TheraAI"],
  ["chat_human", "Chat với chuyên viên"],
  ["appointments", "Lịch gọi với chuyên viên"],
  ["referral", "Mời bạn bè"],
  ["activate", "Kích hoạt máy"],
  ["notifications", "Thông báo"],
];

export interface AppPopupAdmin {
  id: string;
  name: string;
  enabled: boolean;
  market: PopupMarket;
  audience: PopupAudience;
  layout: PopupLayout;
  imageUrl: string | null;
  /** width / height of the picture. */
  imageAspect: number | null;
  title: string;
  body: string;
  ctaLabel: string;
  linkKind: PopupLinkKind;
  linkTarget: string;
  frequency: PopupFrequency;
  priority: number;
  startsAt: string;
  endsAt: string;
  updatedAt: string | null;
  /** Ordinary customers only — staff, testers and App Review are left out. */
  stats: { viewers: number; views: number; clickers: number; clicks: number };
}

export type PopupStatus = "off" | "scheduled" | "live" | "ended";

export function popupStatus(p: Pick<AppPopupAdmin, "enabled" | "startsAt" | "endsAt">, now = Date.now()): PopupStatus {
  if (!p.enabled) return "off";
  if (now < new Date(p.startsAt).getTime()) return "scheduled";
  if (now >= new Date(p.endsAt).getTime()) return "ended";
  return "live";
}

type PopupRow = {
  id: string;
  name: string;
  enabled: boolean;
  market: string;
  audience: string;
  layout: string;
  image_url: string | null;
  image_aspect: number | string | null;
  title: string | null;
  body: string | null;
  cta_label: string | null;
  link_kind: string;
  link_target: string | null;
  frequency: string;
  priority: number;
  starts_at: string;
  ends_at: string;
  updated_at: string | null;
  viewers?: number;
  views?: number;
  clickers?: number;
  clicks?: number;
};

function fromRow(row: PopupRow, previous?: AppPopupAdmin): AppPopupAdmin {
  const aspect = row.image_aspect == null ? null : Number(row.image_aspect);
  return {
    id: row.id,
    name: row.name,
    enabled: row.enabled,
    market: row.market as PopupMarket,
    audience: row.audience as PopupAudience,
    layout: row.layout as PopupLayout,
    imageUrl: row.image_url,
    imageAspect: aspect && Number.isFinite(aspect) ? aspect : null,
    title: row.title ?? "",
    body: row.body ?? "",
    ctaLabel: row.cta_label ?? "",
    linkKind: row.link_kind as PopupLinkKind,
    linkTarget: row.link_target ?? "",
    frequency: row.frequency as PopupFrequency,
    priority: row.priority ?? 0,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    updatedAt: row.updated_at,
    // The save/toggle RPCs return the bare row; keep the numbers we had.
    stats: {
      viewers: Number(row.viewers ?? previous?.stats.viewers ?? 0),
      views: Number(row.views ?? previous?.stats.views ?? 0),
      clickers: Number(row.clickers ?? previous?.stats.clickers ?? 0),
      clicks: Number(row.clicks ?? previous?.stats.clicks ?? 0),
    },
  };
}

export async function fetchAppPopupsAdmin(): Promise<AppPopupAdmin[]> {
  const { data, error } = await supabase.rpc("staff_app_popups" as never);
  if (error) throw error;
  return ((data ?? []) as PopupRow[]).map((row) => fromRow(row));
}

export async function saveAppPopup(p: AppPopupAdmin): Promise<AppPopupAdmin> {
  const { data, error } = await supabase.rpc("staff_save_app_popup" as never, {
    p: {
      id: p.id,
      name: p.name,
      enabled: p.enabled,
      market: p.market,
      audience: p.audience,
      layout: p.layout,
      image_url: p.imageUrl ?? "",
      image_aspect: p.imageAspect == null ? "" : String(Math.round(p.imageAspect * 1000) / 1000),
      title: p.title,
      body: p.body,
      cta_label: p.ctaLabel,
      link_kind: p.linkKind,
      link_target: p.linkKind === "none" ? "" : p.linkTarget,
      frequency: p.frequency,
      priority: p.priority,
      starts_at: p.startsAt,
      ends_at: p.endsAt,
    },
  } as never);
  if (error) throw error;
  return fromRow(data as PopupRow, p);
}

export async function setAppPopupEnabled(p: AppPopupAdmin, enabled: boolean): Promise<AppPopupAdmin> {
  const { data, error } = await supabase.rpc("staff_set_app_popup_enabled" as never, { p_id: p.id, p_enabled: enabled } as never);
  if (error) throw error;
  return fromRow(data as PopupRow, p);
}

export async function deleteAppPopup(id: string): Promise<void> {
  const { error } = await supabase.rpc("staff_delete_app_popup" as never, { p_id: id } as never);
  if (error) throw error;
}

/** The RPCs raise short codes (see the migration); say them in Vietnamese. */
export function popupErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error);
  if (message.includes("store_campaign_staff_only")) return "Tài khoản này không có quyền quản lý popup.";
  if (message.includes("invalid_name")) return "Hãy đặt tên cho popup (tối đa 80 ký tự).";
  if (message.includes("invalid_window")) return "Ngày kết thúc phải sau ngày bắt đầu.";
  if (message.includes("image_required")) return "Popup dạng ảnh cần có ảnh.";
  if (message.includes("invalid_image")) return "Ảnh phải là đường dẫn https.";
  if (message.includes("invalid_title")) return "Popup dạng thẻ cần tiêu đề (tối đa 80 ký tự).";
  if (message.includes("invalid_body")) return "Nội dung tối đa 300 ký tự.";
  if (message.includes("invalid_cta")) return "Hãy nhập chữ trên nút (tối đa 30 ký tự).";
  if (message.includes("invalid_screen")) return "Hãy chọn màn hình sẽ mở.";
  if (message.includes("invalid_url")) return "Đường dẫn phải bắt đầu bằng https:// và không có dấu cách.";
  if (message.includes("invalid_priority")) return "Độ ưu tiên từ -100 đến 100.";
  if (message.includes("image_too_large")) return "Ảnh quá lớn (tối đa 15 MB).";
  if (message.includes("invalid_image_type")) return "File này không phải ảnh.";
  if (message.includes("popup_not_found")) return "Popup này không còn nữa — tải lại trang.";
  if (message.includes("Could not find the function")) return "Database chưa có chức năng popup mở app (chưa chạy migration 202612102100).";
  return message || "Có lỗi, thử lại sau.";
}
