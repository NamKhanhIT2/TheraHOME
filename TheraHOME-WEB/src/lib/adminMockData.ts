// Nav structure + UI vocabulary (role labels/colors) for the Admin/CSKH
// surfaces — these are display config, not seed data, so they stay static.
// The actual user/staff/chat mock arrays that used to live here were
// removed once every view moved to real Supabase data (see src/lib/db.ts
// and CLAUDE.md) — only the shared shapes remain, now populated from
// Supabase.

export interface NavItem {
  id: string;
  label: string;
  icon: string;
  children?: NavItem[];
}

export const NAV_ADMIN: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: "grid" },
  // app_orders — đơn khách đặt trong cửa hàng của app. Không phải bảng
  // `orders` (feed Shopify dùng cho kích hoạt): đơn trong app không cấp
  // quyền truy cập cho ai.
  { id: "orders", label: "Đơn hàng", icon: "shopping-bag" },
  // appointments — khách đặt lịch gặp chuyên viên trong app, gặp qua Google
  // Meet. Ở cả hai menu vì chuyên viên có thể là admin hoặc cskh.
  { id: "appointments", label: "Lịch hẹn", icon: "calendar" },
  { id: "exercises", label: "Lộ trình", icon: "route" },
  // day_video_watch — khách xem bài video 7 ngày đầu (Mux) được bao nhiêu,
  // dừng ở phút nào, ai đang tụt lại (2026-12-04).
  { id: "lesson-watch", label: "Theo dõi xem bài", icon: "play" },
  { id: "products", label: "Sản Phẩm", icon: "box" },
  // subscription_plans — nội dung các gói trả phí trên màn hình nâng cấp của
  // app (tên, giá, quyền lợi). Chỉ là nội dung: sửa ở đây không cấp quyền cho
  // ai, hạn mức thật vẫn nằm ở các hàm phía server.
  { id: "subscription-plans", label: "Gói đăng ký", icon: "star" },
  { id: "coins", label: "Xu & quà tặng", icon: "sparkles" },
  // store_campaigns — the gift popup in the app (copy, products, prices,
  // dates, placement, on/off) — and, since 2026-12-10, app_popups, the
  // popup shown when the app opens (PopupsView). Also in NAV_CARE.
  { id: "store-campaigns", label: "Popup", icon: "megaphone" },
  // Per-product activation contacts, CSKH-managed — cũng có mặt ở NAV_CARE.
  { id: "activation", label: "Kích hoạt", icon: "shield" },
  {
    // Parent id must differ from its first child ("notifications"), or the
    // header title resolver picks the parent for every child page.
    id: "notifications-group",
    label: "Thông báo",
    icon: "bell",
    children: [
      { id: "notifications", label: "Mẫu hệ thống", icon: "bell" },
      { id: "notifications-upsale", label: "Upsale", icon: "megaphone" },
      // Gift vouchers announced by notification (202612102330). Admin only:
      // its RPCs check the admin web role, so it is not in NAV_CARE.
      { id: "notifications-vouchers", label: "Voucher", icon: "gift" },
    ],
  },
  // content_reports RLS grants read/update to both admin and cskh — matches
  // NAV_CARE below.
  { id: "reports", label: "Báo cáo", icon: "flag" },
  { id: "users", label: "User", icon: "users" },
  // Admin-only — accounts here carry a password, unlike the app-user list
  // above, so it's deliberately not added to NAV_CARE.
  { id: "thera-accounts", label: "Tài khoản TheraHOME", icon: "lock" },
  // app_config — hotline, email hỗ trợ, link video "Hướng dẫn nhanh"...
  // Trước 2026-09-04 các giá trị này hardcode trong bundle mobile.
  {
    id: "app-content",
    label: "Nội dung ứng dụng",
    icon: "file-text",
    children: [
      { id: "app-content", label: "Cấu hình chung", icon: "settings" },
      { id: "faq-content", label: "Câu hỏi thường gặp", icon: "message-circle" },
      { id: "onboarding-content", label: "Câu hỏi onboarding", icon: "clipboard-check" },
      { id: "legal-content", label: "Nội dung pháp lý", icon: "shield" },
    ],
  },
  // site_content — giá, FAQ, liên hệ, số liệu trên trang giới thiệu công khai.
  // Trước 2026-09-16 những giá trị này hardcode trong TSX, đổi giá phải deploy.
  { id: "site-content", label: "Nội dung website", icon: "globe" },
  { id: "ai", label: "AI Prompts", icon: "brain" },
];

export const NAV_CARE: NavItem[] = [
  { id: "chat", label: "Chat", icon: "message-circle" },
  // app_orders — đơn khách đặt trong cửa hàng của app. Không phải bảng
  // `orders` (feed Shopify dùng cho kích hoạt): đơn trong app không cấp
  // quyền truy cập cho ai.
  { id: "orders", label: "Đơn hàng", icon: "shopping-bag" },
  // appointments — khách đặt lịch gặp chuyên viên trong app, gặp qua Google
  // Meet. Ở cả hai menu vì chuyên viên có thể là admin hoặc cskh.
  { id: "appointments", label: "Lịch hẹn", icon: "calendar" },
  { id: "activation", label: "Kích hoạt", icon: "shield" },
  // Full Community management — official posts, per-market pinning AND the
  // Thử thách editor. Moved out of NAV_ADMIN on 2026-09-05 at the owner's
  // request; the accompanying migration widened the `challenges` policies
  // from admin-only to admin+cskh so the editor actually works here.
  { id: "community", label: "Cộng đồng", icon: "message-square" },
  { id: "reports", label: "Báo cáo", icon: "flag" },
  { id: "notifications", label: "Mẫu hệ thống", icon: "bell" },
  // user_quiz_attempts + phase_purchases. Moved out of NAV_ADMIN on
  // 2026-09-05 at the owner's request — reading survey answers and phase
  // purchases is customer-care work, and RLS already grants cskh SELECT on
  // both tables ("web admin cskh select all ...").
  { id: "insights", label: "Khảo sát & Giao dịch", icon: "trending-up" },
  // Read-only: who holds which plan, and until when. Added 2026-10-13 at the
  // owner's request, deliberately NOT the admin "Gói đăng ký" tab — that one
  // edits plan copy and grants plans, and `subscription_holders()` is the
  // only part of it RLS lets a cskh caller read.
  { id: "subscribers", label: "Người đăng ký", icon: "star" },
  // CSKH posts the parcels, so the xu list belongs on their surface too.
  { id: "coins", label: "Xu & quà tặng", icon: "sparkles" },
  // store_campaigns, edited through the staff_* RPCs (202612101000) —
  // owner, 2026-12-10: "làm thêm 1 mục trên web cskh có thể quản lý được
  // popup quà tặng".
  { id: "store-campaigns", label: "Popup", icon: "megaphone" },
  { id: "users", label: "User", icon: "users" },
];

export const USER_ROLE_OPTIONS: [string, string][] = [
  ["user", "Người dùng"],
  ["collaborator", "CTV chăm sóc"],
  ["restricted", "Hạn chế"],
];

export type SampleUserRole = "user" | "collaborator" | "restricted";
// "unactivated": signed in but hasn't claimed a contact yet (see
// TheraHOME-APP/CLAUDE.md's activation pass — activation is opt-in now,
// no longer required to use the app) — distinct from "inactive", which
// implies they once had an active program and lost it.
export type SampleUserStatus = "active" | "paused" | "inactive" | "unactivated";

export interface SampleUser {
  id: string | number;
  name: string;
  avatarColor?: string;
  contact: string;
  area: string;
  /** Where the CALENDAR says they are — the same number the app shows them,
   * derived from activated_at, never from user_programs.current_day (dead
   * since the calendar-unlock rewrite; see fetchAppUsers). null when the user
   * has no activated program yet — render as N/A. */
  day: number | null;
  /** How many days they have actually finished, and how long the roadmap is.
   * `day` says where they should be; this says what they did. */
  daysDone: number | null;
  totalDays: number | null;
  /** The fraction behind the adherence percentage: days finished out of days
   * that had come due. "1/14" makes a support call obvious in a way "7%"
   * does not. */
  daysDoneDue: number | null;
  daysDue: number | null;
  adherence: number | null;
  status: SampleUserStatus;
  joined: string;
  role: SampleUserRole;
  locked: boolean;
  /** profiles.email/phone directly — editable by admin/cskh via
   * admin_update_user_contact, distinct from `contact` above (the claimed
   * user_access_contacts value, read-only, used for order matching). */
  email: string | null;
  phone: string | null;
  /** profiles.country — the market whose prices, product links, program
   * videos and pinned posts this customer sees. Editable from the user
   * drawer so a wrong pick at onboarding does not need a SQL fix. */
  country: TheraAccountCountry | null;
}

export const ROLE_META: Record<SampleUserRole, [string, string, string]> = {
  user: ["Người dùng", "var(--text-secondary)", "var(--bg-card-alt)"],
  collaborator: ["CTV chăm sóc", "var(--color-primary)", "var(--color-primary-tint-10)"],
  restricted: ["Hạn chế", "#B9860B", "rgba(185,134,11,0.12)"],
};

// Tài khoản TheraHOME — accounts an Admin issues directly (email+password
// via Supabase Auth, no OAuth), extending profiles rather than a separate
// table. See TheraHOME-APP/supabase/migrations/202608181200_theraccount_columns_and_guard.sql.
// 'admin' and 'cskh' are the two web-staff types (see current_web_roles()'s
// account_type fallback branch, migration
// 202608230900_thera_accounts_web_roles_and_admin_seed.sql) — 'admin' is a
// single seeded account, not creatable through the UI (see
// TheraAccountsView.tsx's ACCOUNT_TYPE_OPTIONS).
export type TheraAccountType = "admin" | "admin_issued" | "review" | "staff" | "partner" | "tester" | "cskh";
export type TheraAccessLevel = "free" | "premium" | "admin_granted";

/** Market the account's app content follows (profiles.country). */
export type TheraAccountCountry = "VN" | "US" | "MALAY";

/** Labels match the market tabs used across Admin (VN / UK / ML). */
export const COUNTRY_META: Record<TheraAccountCountry, string> = {
  VN: "VN · Việt Nam",
  US: "UK · Anh / EU / Mỹ",
  MALAY: "ML · Malaysia",
};

export const COUNTRY_OPTIONS: TheraAccountCountry[] = ["VN", "US", "MALAY"];

export interface TheraAccount {
  id: string;
  /** Legacy handle. No longer collected when creating an account (owner,
   * 2026-11-03) — kept because existing rows have one, and because an old
   * no-email account's login address is still <username>@thera.local. */
  username: string;
  /** The real email the account signs in with. Null on accounts created
   * before the email became mandatory; those sign in as the synthetic
   * address instead. Use `theraLoginAddress()` rather than reading this. */
  email: string | null;
  fullName: string;
  accountType: TheraAccountType;
  accessLevel: TheraAccessLevel;
  country: TheraAccountCountry;
  locked: boolean;
  expiresAt: string | null;
  onboardingCompleted: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  notes: string | null;
}

export const ACCOUNT_TYPE_META: Record<TheraAccountType, string> = {
  admin: "Quản trị viên",
  admin_issued: "Người dùng được cấp",
  review: "App Review",
  staff: "Nhân viên",
  partner: "Đối tác",
  tester: "Tester",
  cskh: "Chăm sóc khách hàng",
};

// Matches TheraHOME-APP's ReportReason (src/hooks/useCommunity.ts).
export const REPORT_REASON_META: Record<string, string> = {
  spam: "Spam",
  inappropriate: "Nội dung không phù hợp",
  harassment: "Quấy rối",
  other: "Khác",
};

export const ACCESS_LEVEL_META: Record<TheraAccessLevel, string> = {
  free: "Free",
  premium: "Premium / Pro",
  admin_granted: "Toàn quyền",
};

export interface ChatMessage {
  id?: string;
  from: "user" | "admin";
  text: string;
  /** Formatted for display. */
  time: string;
  /** The same instant, unformatted — `time` is a vi-VN string that cannot be
   * parsed back, and the day separators need to compare dates. */
  createdAt?: string;
  imageUrl?: string | null;
  attachmentKind?: "image" | "video" | null;
  readAt?: string | null;
  editedAt?: string | null;
  deletedAt?: string | null;
  replyToMessageId?: string | null;
  reactions?: { id: string; userId: string; emoji: string }[];
  /** Drawn in the thread the instant Send is pressed, before the server has
   * it. Replaced by the real row when the write comes back. */
  sending?: boolean;
}

export interface ChatThread {
  id: string;
  userId: string;
  user: string;
  /** App language the customer reads in (profiles.language) — shown as a
   * badge so the specialist replies in the right language. */
  language?: "vi" | "en" | "ms";
  /** Market the customer belongs to (profiles.country). */
  country?: "VN" | "US" | "MALAY" | null;
  avatarColor?: string;
  avatarUrl?: string | null;
  unread: boolean;
  /** Formatted time of the LAST message, which is what a chat list shows —
   * not the time the thread was created. */
  time: string;
  /** The same instant as an ISO string, so the list can be sorted on it. */
  lastMessageAt?: string;
  /** The last message, for the one-line preview under the name. The
   * conversation itself is NOT here: it is loaded per thread, only for the
   * one being read. */
  lastBody: string;
  lastFrom: "user" | "admin";
  lastAttachmentKind?: "image" | "video" | null;
  lastDeleted?: boolean;
  unreadCount?: number;
  /** The paid tier this customer holds, or null. Shown as a badge because
   * "Chuyên viên trả lời ưu tiên trong 2 giờ" and "Hỗ trợ ưu tiên 24/7" are
   * sold on the paywall, and nobody could honour them while the chat list
   * gave no sign of who had paid. */
  planName?: string | null;
  planCode?: string | null;
  /** The plan's position in the ladder, for sorting the queue by who is owed
   * the fastest answer. Higher is a higher tier. */
  planRank?: number | null;
  /** The phone this customer activated with (user_access_contacts), exactly
   * as they typed it. Null for the ~11% who activated with an email instead.
   * It is here because it is usually the only way to reach them outside the
   * app — Zalo, or a call — and CSKH was having to leave the conversation to
   * look it up. */
  activationPhone?: string | null;
  /** On an AI-assistant thread: how many questions the customer has asked
   * TheraAI. Absent on support threads. */
  aiQuestionCount?: number;
}

