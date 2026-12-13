"use client";

// Kích hoạt: the phone/email allowed to activate each product. The mobile
// app's activation flow matches the user's entered contact against these rows
// — one product unlocks only if its own list contains that contact (see
// migration 202609011000_per_product_activation).
//
// Contacts arrive two ways. CSKH still types one in by hand, and since
// 202609151000 a Shopify order queues its own phone + email automatically,
// pending approval (`disabled = true` — listed here but granting nothing until
// someone presses Duyệt). An order's phone and email share a `sourceOrderId`,
// which is what lets one customer show as one line, "+84…/ khach@gmail.com",
// instead of two rows for the same person.
//
// Every customer also carries what they bought — Đơn lẻ (machine alone, so no
// pillow), Combo or Khác (202612131600). A Shopify order brings its own; a
// contact typed in by hand must have one picked before it can be added, since
// those buyers (Messenger, Shopee, Zalo) are the ones no order describes.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  approveActivationContactsByIds,
  dismissActivationContactsByIds,
  fetchActivationProducts,
  fetchProductActivationContacts,
  addProductActivationContact,
  deleteProductActivationContact,
  approveOrderActivationContacts,
  approveAllQueuedActivationContacts,
  dismissOrderActivationContacts,
  setActivationContactsPurchaseType,
  PURCHASE_TYPES,
  type ActivationProduct,
  type ActivationContact,
  type PurchaseType,
} from "@/lib/db";
import { SectionCard, PrimaryBtn, GhostBtn, Badge, PillTabs, inputStyle } from "@/components/ui/primitives";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Icon } from "@/components/ui/Icon";
import { pushToast } from "@/components/ui/Toast";
import { errorCode, errorMessage } from "@/lib/errorMessage";

function addErrorMessage(error: unknown): string {
  // errorMessage(), not `error instanceof Error`: a PostgREST insert error is
  // a plain object, so the old guard read an empty string and every failure —
  // including "already listed" — fell through to "Vui lòng thử lại", a retry
  // that could never succeed. See src/lib/errorMessage.ts.
  const message = errorMessage(error).toLowerCase();
  if (message.includes("invalid_contact")) return "Số điện thoại/email không đúng định dạng.";
  if (errorCode(error) === "23505" || message.includes("duplicate") || message.includes("unique")) {
    return "Số điện thoại/email này đã có trong danh sách của sản phẩm.";
  }
  if (message.includes("row-level security") || message.includes("permission")) return "Tài khoản hiện tại không có quyền quản lý kích hoạt.";
  return "Không thể thêm. Vui lòng thử lại.";
}

/** When an add is refused as a duplicate, say WHERE the existing entry is.
 * "Already listed" alone left the owner hunting: the row had come in from a
 * Shopify order days earlier and sat far below the fold. This names its
 * source and state, and the caller filters the list down to it. */
function duplicateMessage(existing: ContactGroup): string {
  const source = existing.note ? existing.note : "thêm tay";
  const state = existing.claimedByUserId
    ? `khách${existing.claimedByName ? ` ${existing.claimedByName}` : ""} đã kích hoạt`
    : existing.pending
      ? "đang chờ duyệt"
      : "đã duyệt, khách chưa kích hoạt";
  return `Số này đã có sẵn trong danh sách (${source} — ${state}). Không cần thêm lại.`;
}

/**
 * Dialling codes for the markets this store serves. The market cannot supply
 * one on its own — 'US' here covers "UK · Anh / EU / Mỹ", spanning +44, +1 and
 * the EU codes — so whoever types the number picks it.
 */
const DIALLING_CODES = ["84", "44", "60", "1"] as const;

/** How many queued orders to show before "Xem thêm". Deliberately small: the
 * per-product cards underneath are where a contact gets added BY HAND, and
 * that is still the only route for a customer who did not buy on Shopify. At
 * 20 rows the queue buried them under several screens of scrolling and the
 * manual box looked like it had been removed. */
/** How a marketplace is written for CSKH. The column stores a lowercase slug
 * from the POS webhook; everywhere it is shown to a person it goes through
 * here, so the brand is spelled one way. */
const TEN_SAN: Record<string, string> = { shopee: "Shopee", tiktok: "TikTok" };

const QUEUE_FIRST_PAGE = 6;
const QUEUE_MORE = 20;

/** Pass the typed value through untouched; `activation_contact_candidates()`
 * in the database decides whether it is an email, a phone or an order code,
 * and every caller (this box, the app, both activation RPCs) now asks that one
 * function instead of guessing.
 *
 * This used to strip every non-digit and prefix a dialling code, which is how
 * a Shopee order code "251231EXAMPLE1" became the phone number "+84251231" —
 * silently, and able to collide with a real customer's number. Measured on
 * production 2026-12-13. The dialling-code picker went with it: one box takes
 * all three kinds (owner, 2026-12-13), and 1776 of 1776 stored phone numbers
 * were +84 anyway. */
function toStoredContact(typed: string): string {
  return typed.trim();
}

/** Phone numbers stay in the stored E.164 form, only spaced out to be read.
 * The app serves VN, US and Malaysia, so the domestic "0902846888" is not an
 * option here: it is ambiguous across markets, and +1/+60 numbers have no
 * trunk zero to show in the first place. E.164 is also exactly the string the
 * customer has to match, so what CSKH reads is what the database compares.
 * The raw value is still one hover away (title=) and search accepts whatever
 * shape someone types. */
function formatContact(value: string, type: "email" | "phone" | "order_code"): string {
  // An order code is read back to the marketplace character for character, so
  // it is never regrouped or spaced.
  if (type === "order_code") return value.trim().toUpperCase();
  if (type === "email" || !value.startsWith("+")) return value;
  const digits = value.slice(1);
  const code = DIALLING_CODES.find((c) => digits.startsWith(c));
  if (!code) return value;
  const national = digits.slice(code.length);
  const groups: string[] = [];
  for (let i = 0; i < national.length; i += 3) groups.push(national.slice(i, i + 3));
  // A trailing lone digit reads badly ("415 555 012 3") — fold it back.
  if (groups.length > 1 && groups[groups.length - 1].length === 1) {
    groups[groups.length - 2] += groups.pop();
  }
  return `+${code} ${groups.join(" ")}`;
}

/** One customer, not one contact: the phone and the email of a single order
 * are one entry. A hand-added contact has no order, so it stands alone. */
interface ContactGroup {
  key: string;
  productId: string;
  sourceOrderId: string | null;
  rows: ActivationContact[];
  /** "+84 856 239 030 / khach@gmail.com" — phone first, the way CSKH reads it. */
  label: string;
  /** Exact stored values, shown on hover and searched against. */
  rawLabel: string;
  /** Every digit of every contact, so a search typed in any shape still hits. */
  digits: string;
  note: string | null;
  claimedByUserId: string | null;
  claimedByName: string | null;
  pending: boolean;
  purchaseType: PurchaseType | null;
  /** "shopee" | "tiktok" when this came from the marketplace feed. CSKH has to
   * see WHICH marketplace: the order code is the only thing the customer can
   * quote, and it is checked against that marketplace's own order list. */
  marketplace: string | null;
}

/** The row's order-type picker. Unknown is shown as its own muted choice
 * rather than a blank, so a gap reads as a gap and can be filled in place. */
const typeSelectStyle: CSSProperties = {
  ...inputStyle,
  width: 150,
  flex: "none",
  padding: "6px 8px",
  fontSize: 12.5,
};

function TypeSelect({
  value,
  busy,
  onChange,
}: {
  value: PurchaseType | null;
  busy: boolean;
  onChange: (type: PurchaseType) => void;
}) {
  return (
    <select
      value={value ?? ""}
      disabled={busy}
      onChange={(e) => {
        if (e.target.value) onChange(e.target.value as PurchaseType);
      }}
      aria-label="Loại đơn"
      title="Khách mua gì: Đơn lẻ (chỉ máy, chưa có gối), Combo (máy + gối) hay Khác"
      style={{ ...typeSelectStyle, color: value ? "var(--text-primary)" : "var(--text-muted)" }}
    >
      {value ? null : <option value="">Chưa rõ loại đơn</option>}
      {PURCHASE_TYPES.map(([type, label]) => (
        <option key={type} value={type}>{label}</option>
      ))}
    </select>
  );
}

function groupContacts(rows: ActivationContact[]): ContactGroup[] {
  const groups: ContactGroup[] = [];
  const byOrder = new Map<string, ContactGroup>();
  for (const row of rows) {
    const existing = row.sourceOrderId ? byOrder.get(row.sourceOrderId) : undefined;
    if (existing) {
      existing.rows.push(row);
      continue;
    }
    const group: ContactGroup = {
      key: row.sourceOrderId ?? row.id,
      productId: row.productId,
      sourceOrderId: row.sourceOrderId,
      rows: [row],
      label: "",
      rawLabel: "",
      digits: "",
      note: row.note,
      claimedByUserId: null,
      claimedByName: null,
      pending: row.disabled,
      purchaseType: null,
      marketplace: null,
    };
    groups.push(group);
    if (row.sourceOrderId) byOrder.set(row.sourceOrderId, group);
  }
  for (const group of groups) {
    // Phone first — it is the contact the customer actually ordered with and
    // the one they are most likely to type into the app.
    const thuTu = { phone: 0, email: 1, order_code: 2 } as const;
    group.rows.sort((a, b) => thuTu[a.contactType] - thuTu[b.contactType]);
    group.label = group.rows.map((r) => formatContact(r.contactValue, r.contactType)).join(" / ");
    group.rawLabel = group.rows.map((r) => r.contactValue).join(" / ");
    group.digits = group.rows.map((r) => r.contactValue.replace(/[^0-9]/g, "")).join(" ");
    // `some`, not the first row: approving moves an order's phone and email
    // together, but if a pair ever ends up half-approved the order belongs in
    // the queue so someone can finish it, not silently in the granted list.
    group.pending = group.rows.some((r) => r.disabled);
    const claimed = group.rows.find((r) => r.claimedByUserId);
    group.claimedByUserId = claimed?.claimedByUserId ?? null;
    group.claimedByName = claimed?.claimedByName ?? null;
    group.purchaseType = group.rows.find((r) => r.purchaseType)?.purchaseType ?? null;
    group.marketplace = group.rows.find((r) => r.marketplace)?.marketplace ?? null;
  }
  return groups;
}

function matchesFilter(group: ContactGroup, needle: string): boolean {
  if (!needle) return true;
  if (group.rawLabel.toLowerCase().includes(needle)) return true;
  if (group.label.toLowerCase().includes(needle)) return true;
  if ((group.claimedByName ?? "").toLowerCase().includes(needle)) return true;
  if ((group.note ?? "").toLowerCase().includes(needle)) return true;
  // "đơn lẻ", "combo", or "chưa rõ" to find the customers still to be asked.
  const typeLabel = PURCHASE_TYPES.find(([t]) => t === group.purchaseType)?.[1] ?? "Chưa rõ loại đơn";
  if (typeLabel.toLowerCase().includes(needle)) return true;
  // Typing a number in any shape should find it: "0902846888", "902 846 888"
  // and "+84902846888" all reduce to the same digits, minus the trunk zero
  // that the E.164 form never carries.
  const typedDigits = needle.replace(/[^0-9]/g, "").replace(/^0+/, "");
  return typedDigits.length >= 4 && group.digits.includes(typedDigits);
}

/** The two states a granted contact can be in, as the badges already name
 * them. "Chờ duyệt" is deliberately not one of them: a queued Shopify order
 * has been granted nothing yet, so it belongs to the queue card above, not to
 * this split. */
type StatusFilter = "all" | "unused" | "claimed";

function matchesStatus(group: ContactGroup, status: StatusFilter): boolean {
  if (status === "all") return true;
  return status === "claimed" ? !!group.claimedByUserId : !group.claimedByUserId;
}

export function ActivationView() {
  const [products, setProducts] = useState<ActivationProduct[] | null>(null);
  const [contacts, setContacts] = useState<ActivationContact[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});
  /** The order type picked for the contact being typed, per product. */
  const [draftTypes, setDraftTypes] = useState<Record<string, PurchaseType | "">>({});
  /** Group whose order type is being saved, so its picker locks meanwhile. */
  const [typeBusyKey, setTypeBusyKey] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  // Opens on "Đã kích hoạt": the question CSKH actually arrives with is who
  // is already in, not the whole 1800-row contact catalogue (owner,
  // 2026-12-13). "Tất cả" and "Chưa sử dụng" are one click away.
  const [status, setStatus] = useState<StatusFilter>("claimed");
  const [deleteTarget, setDeleteTarget] = useState<ContactGroup | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [queueShown, setQueueShown] = useState(QUEUE_FIRST_PAGE);
  const [approveAllOpen, setApproveAllOpen] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);
  const [dismissTarget, setDismissTarget] = useState<ContactGroup | null>(null);
  const [queueOpen, setQueueOpen] = useState(true);

  function reload() {
    Promise.all([fetchActivationProducts(), fetchProductActivationContacts()])
      .then(([prods, rows]) => {
        setProducts(prods);
        setContacts(rows);
      })
      .catch(() => pushToast("Không thể tải danh sách kích hoạt"));
  }
  useEffect(reload, []);

  const allGroups = useMemo(() => groupContacts(contacts ?? []), [contacts]);
  const needle = filter.trim().toLowerCase();

  /** Queued orders, newest first — the order they were placed in is what CSKH
   * cares about, and fetchProductActivationContacts already sorts by created. */
  const queue = useMemo(
    () => allGroups.filter((g) => g.pending).filter((g) => matchesFilter(g, needle)),
    [allGroups, needle],
  );
  const queueTotal = useMemo(() => allGroups.filter((g) => g.pending).length, [allGroups]);

  /** Everything already granted that matches the search box, before the
   * status tabs narrow it — the tab counts are taken from here so they agree
   * with what a click actually shows. */
  const liveMatching = useMemo(
    () => allGroups.filter((g) => !g.pending && matchesFilter(g, needle)),
    [allGroups, needle],
  );

  const statusCounts = useMemo(() => {
    const claimed = liveMatching.filter((g) => g.claimedByUserId).length;
    return { all: liveMatching.length, claimed, unused: liveMatching.length - claimed };
  }, [liveMatching]);

  const liveByProduct = useMemo(() => {
    const map = new Map<string, ContactGroup[]>();
    for (const group of liveMatching) {
      if (!matchesStatus(group, status)) continue;
      const list = map.get(group.productId) ?? [];
      list.push(group);
      map.set(group.productId, list);
    }
    return map;
  }, [liveMatching, status]);

  const productNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products ?? []) map.set(p.id, p.name);
    return map;
  }, [products]);

  async function addContact(productId: string) {
    const draft = (drafts[productId] ?? "").trim();
    // Was `|| addingFor`: adding a contact to product B while product A's
    // add was in flight was silently dropped.
    if (!draft || addingFor === productId) return;
    const purchaseType = draftTypes[productId];
    if (!purchaseType) {
      setAddErrors((cur) => ({ ...cur, [productId]: "Chọn loại đơn trước khi thêm: Đơn lẻ, Combo hoặc Khác." }));
      return;
    }
    try {
      setAddingFor(productId);
      setAddErrors((cur) => ({ ...cur, [productId]: "" }));
      await addProductActivationContact(productId, toStoredContact(draft), purchaseType);
      setDrafts((cur) => ({ ...cur, [productId]: "" }));
      // Cleared too: the next customer must be asked afresh, not inherit the
      // last one's answer.
      setDraftTypes((cur) => ({ ...cur, [productId]: "" }));
      pushToast("Đã thêm vào danh sách kích hoạt");
      reload();
    } catch (error) {
      console.error("Unable to add activation contact", error);
      // A duplicate is not a failure to fix, it is a row to find: point at it.
      const stored = toStoredContact(draft);
      // Compare case-insensitively: an order code is stored upper-cased, so
      // "251231example1" would otherwise look like a different row than the
      // duplicate the database just rejected.
      const nhuNhau = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
      const existing = errorCode(error) === "23505"
        ? allGroups.find((g) => g.productId === productId && g.rows.some((r) => nhuNhau(r.contactValue, stored)))
        : undefined;
      if (existing) {
        setAddErrors((cur) => ({ ...cur, [productId]: duplicateMessage(existing) }));
        setFilter(stored);
        if (existing.pending) setQueueOpen(true);
      } else {
        setAddErrors((cur) => ({ ...cur, [productId]: addErrorMessage(error) }));
      }
    } finally {
      setAddingFor(null);
    }
  }

  async function changePurchaseType(group: ContactGroup, purchaseType: PurchaseType) {
    if (typeBusyKey || purchaseType === group.purchaseType) return;
    const ids = new Set(group.rows.map((r) => r.id));
    try {
      setTypeBusyKey(group.key);
      await setActivationContactsPurchaseType([...ids], purchaseType);
      // Patched in place rather than reloaded: a reload re-fetches every
      // contact (2,600+) just to change one label.
      setContacts((cur) => (cur ?? []).map((r) => (ids.has(r.id) ? { ...r, purchaseType } : r)));
      pushToast(`Đã lưu loại đơn: ${PURCHASE_TYPES.find(([t]) => t === purchaseType)?.[1] ?? purchaseType}`);
    } catch (error) {
      console.error("Unable to save purchase type", error);
      pushToast("Không thể lưu loại đơn. Vui lòng thử lại.");
    } finally {
      setTypeBusyKey(null);
    }
  }

  async function approveOrder(group: ContactGroup) {
    // A marketplace order has NO source_order_id — it comes straight from the
    // POS webhook, not from `orders`. The old guard returned here, so Duyệt
    // did nothing at all, silently, for every Shopee and TikTok order.
    if (busyOrderId) return;
    try {
      setBusyOrderId(group.key);
      if (group.sourceOrderId) {
        await approveOrderActivationContacts(group.sourceOrderId);
      } else {
        await approveActivationContactsByIds(group.rows.map((r) => r.id));
      }
      pushToast("Đã duyệt · khách kích hoạt được ngay");
      reload();
    } catch (error) {
      console.error("Unable to approve order activation contacts", error);
      pushToast("Không thể duyệt. Vui lòng thử lại.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function dismissOrder(group: ContactGroup) {
    if (busyOrderId) return;
    try {
      setBusyOrderId(group.key);
      if (group.sourceOrderId) {
        await dismissOrderActivationContacts(group.sourceOrderId);
      } else {
        await dismissActivationContactsByIds(group.rows.map((r) => r.id));
      }
      setDismissTarget(null);
      pushToast("Đã bỏ qua đơn này");
      reload();
    } catch (error) {
      console.error("Unable to dismiss order activation contacts", error);
      pushToast("Không thể bỏ qua. Vui lòng thử lại.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function confirmApproveAll() {
    try {
      setApprovingAll(true);
      const count = await approveAllQueuedActivationContacts();
      setApproveAllOpen(false);
      pushToast(`Đã duyệt ${count} liên hệ từ hàng chờ`);
      reload();
    } catch (error) {
      console.error("Unable to approve the activation queue", error);
      pushToast("Không thể duyệt hàng loạt. Vui lòng thử lại.");
    } finally {
      setApprovingAll(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      // A grouped row is one customer, so deleting it removes both their phone
      // and their email — leaving one behind would keep the product unlockable.
      for (const row of deleteTarget.rows) await deleteProductActivationContact(row.id);
      setDeleteTarget(null);
      pushToast("Đã xoá khỏi danh sách kích hoạt");
      reload();
    } catch (error) {
      console.error("Unable to delete activation contact", error);
      pushToast("Không thể xoá. Vui lòng thử lại.");
    } finally {
      setDeleting(false);
    }
  }

  if (!products || !contacts) return <div style={{ color: "var(--text-secondary)" }}>Đang tải...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* The explainer that used to sit here is gone (owner, 2026-10-08): the
          two people who use this page know what it does, and it was pushing
          the list down by four lines every visit. The queue card below still
          explains the one genuinely surprising rule — that a Shopify order
          grants nothing until someone approves it. */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {/* Counts come from the same list the tabs filter, so they follow the
            search box rather than claiming a total the click cannot show. */}
        <PillTabs
          options={[
            ["all", `Tất cả (${statusCounts.all})`],
            ["unused", `Chưa sử dụng (${statusCounts.unused})`],
            ["claimed", `Đã kích hoạt (${statusCounts.claimed})`],
          ]}
          value={status}
          onChange={setStatus}
          marginBottom={0}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#fff", border: "1px solid var(--border-input)", borderRadius: 10, padding: "8px 12px", width: 260 }}>
          <Icon name="search" size={15} color="var(--text-muted)" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Tìm SĐT/email/mã đơn/tên khách..."
            style={{ border: "none", outline: "none", flex: 1, fontFamily: "var(--font-family)", fontSize: 13 }}
          />
        </div>
      </div>

      {/* Shown under every tab. It used to be hidden under "Đã kích hoạt" —
          nothing in the queue is activated yet, so it read as a distraction.
          That stopped being true twice over: the tab is now the default, and
          the queue is where Shopee/TikTok orders wait for a human. Hiding it
          would hide the one thing on this page that needs doing. */}
      {queueTotal > 0 ? (
        <SectionCard
          title="Đơn chờ duyệt"
          action={
            <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "var(--text-muted)" }}>
              <span style={{ fontWeight: 700, color: "#B9860B", background: "rgba(185,134,11,0.12)", borderRadius: 999, padding: "2px 8px" }}>
                {queueTotal} đơn
              </span>
              <PrimaryBtn icon="check" onClick={() => setApproveAllOpen(true)} disabled={approvingAll}>
                Duyệt tất cả
              </PrimaryBtn>
              <button
                onClick={() => setQueueOpen((open) => !open)}
                aria-label={queueOpen ? "Thu gọn hàng chờ" : "Mở hàng chờ"}
                title={queueOpen ? "Thu gọn để xem danh sách sản phẩm bên dưới" : "Mở hàng chờ"}
                style={{ border: "none", background: "none", cursor: "pointer", display: "flex", padding: 4 }}
              >
                <Icon name={queueOpen ? "chevron-down" : "chevron-right"} size={18} color="var(--text-muted)" />
              </button>
            </span>
          }
        >
          <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: queueOpen ? 8 : 0 }}>
            Đơn từ <strong>Shopify</strong>, <strong>Shopee</strong> và <strong>TikTok</strong> về đây tự động và <strong>chưa cấp quyền gì</strong>. Bấm Duyệt thì khách kích hoạt được: đơn Shopify bằng SĐT hoặc email, đơn sàn bằng <strong>mã đơn trên sàn</strong> — Shopee không cho shop xem số điện thoại thật của khách, nên mã đơn là cách duy nhất. Nếu khách đã có tài khoản, lộ trình mở khoá ngay.{" "}
            <strong>Khách mua ngoài các kênh trên</strong> thì thêm tay ở ô của từng sản phẩm bên dưới, như trước nay.
          </div>
          {queueOpen ? (
          <>
          {queue.length === 0 ? (
            <div style={{ padding: "16px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
              Không có đơn nào khớp tìm kiếm.
            </div>
          ) : (
            queue.slice(0, queueShown).map((group, i) => (
              <div key={group.key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: i > 0 ? "1px solid var(--divider)" : "none" }}>
                {/* A marketplace parcel, visibly not the Shopify bag — these
                    two arrive by different routes and are approved against
                    different things, so they must not look alike. */}
                <Icon
                  name={group.marketplace ? "box" : "shopping-bag"}
                  size={15}
                  color={group.marketplace ? "#C2410C" : "var(--text-muted)"}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div title={group.rawLabel} style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text-primary)", wordBreak: "break-word" }}>{group.label}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>
                    {group.note ?? (group.marketplace ? `Đơn ${TEN_SAN[group.marketplace] ?? group.marketplace}` : "Đơn Shopify")}
                    {products.length > 1 ? ` · ${productNameById.get(group.productId) ?? group.productId}` : ""}
                  </div>
                </div>
                {group.marketplace ? (
                  <Badge color="#C2410C" bg="rgba(194,65,12,0.12)">
                    {TEN_SAN[group.marketplace] ?? group.marketplace}
                  </Badge>
                ) : null}
                <TypeSelect value={group.purchaseType} busy={typeBusyKey === group.key} onChange={(t) => changePurchaseType(group, t)} />
                {/* Keyed on group.key, not sourceOrderId: a marketplace order
                    has none, and `null === null` made every one of them read
                    "Đang xử lý..." forever while nothing was running. */}
                <PrimaryBtn icon="check" onClick={() => approveOrder(group)} disabled={busyOrderId !== null}>
                  {busyOrderId === group.key ? "Đang xử lý..." : "Duyệt"}
                </PrimaryBtn>
                <GhostBtn color="var(--error)" onClick={() => setDismissTarget(group)} disabled={busyOrderId !== null}>
                  Bỏ qua
                </GhostBtn>
              </div>
            ))
          )}
          {queue.length > queueShown ? (
            <div style={{ textAlign: "center", paddingTop: 12 }}>
              <GhostBtn onClick={() => setQueueShown((n) => n + QUEUE_MORE)}>
                Xem thêm ({queue.length - queueShown} đơn)
              </GhostBtn>
            </div>
          ) : null}
          </>
          ) : null}
        </SectionCard>
      ) : null}

      {products.map((product) => {
        const rows = liveByProduct.get(product.id) ?? [];
        const total = allGroups.filter((g) => !g.pending && g.productId === product.id).length;
        return (
          <SectionCard
            key={product.id}
            title={product.name}
            action={
              <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "var(--text-muted)" }}>
                {!product.roadmapPublished ? (
                  <span title="Khách kích hoạt sẽ thấy thẻ 'Lộ trình đang hoàn thiện' cho tới khi Admin xuất bản ở tab Lộ trình" style={{ fontWeight: 700, color: "#B9860B", background: "rgba(185,134,11,0.12)", borderRadius: 999, padding: "2px 8px" }}>
                    Lộ trình chưa xuất bản
                  </span>
                ) : null}
                {/* `total` ignores both the search box and the tabs, so show it
                    alone only when nothing is narrowing the list — otherwise the
                    header would claim 659 above three visible rows. */}
                {status === "all" && !needle ? `${total} khách` : `${rows.length} / ${total} khách`}
              </span>
            }
          >
            <div style={{ display: "flex", gap: 10, marginBottom: 6 }}>
              <input
                value={drafts[product.id] ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  setDrafts((cur) => ({ ...cur, [product.id]: value }));
                  setAddErrors((cur) => ({ ...cur, [product.id]: "" }));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void addContact(product.id);
                }}
                placeholder="SĐT, email hoặc mã đơn sàn (Shopee/TikTok)"
                style={{ ...inputStyle, flex: 1 }}
              />
              {/* Required: a hand-added customer bought outside Shopify, so
                  this is the only place their order type can come from. */}
              <select
                value={draftTypes[product.id] ?? ""}
                onChange={(e) => {
                  const value = e.target.value as PurchaseType | "";
                  setDraftTypes((cur) => ({ ...cur, [product.id]: value }));
                  setAddErrors((cur) => ({ ...cur, [product.id]: "" }));
                }}
                aria-label="Loại đơn"
                style={{ ...inputStyle, width: 150, flex: "none", color: draftTypes[product.id] ? "var(--text-primary)" : "var(--text-muted)" }}
              >
                <option value="" disabled>Loại đơn…</option>
                {PURCHASE_TYPES.map(([type, label]) => (
                  <option key={type} value={type}>{label}</option>
                ))}
              </select>
              <PrimaryBtn icon="plus" onClick={() => addContact(product.id)} disabled={addingFor === product.id || !(drafts[product.id] ?? "").trim()}>
                {addingFor === product.id ? "Đang thêm..." : "Thêm"}
              </PrimaryBtn>
            </div>
            {addErrors[product.id] ? (
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--error)", marginBottom: 6 }}>{addErrors[product.id]}</div>
            ) : null}
            {rows.length === 0 ? (
              <div style={{ padding: "16px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
                {filter.trim()
                  ? "Không có liên hệ khớp tìm kiếm."
                  : status === "claimed"
                    ? "Chưa có khách nào kích hoạt sản phẩm này."
                    : status === "unused"
                      ? "Mọi khách trong danh sách đều đã kích hoạt."
                      : "Chưa có liên hệ nào cho sản phẩm này."}
              </div>
            ) : (
              rows.map((group, i) => (
                <div key={group.key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: i > 0 ? "1px solid var(--divider)" : "none" }}>
                  <Icon
                    name={
                      group.marketplace
                        ? "box"            // don tu san: mot kien hang, khac "shopping-bag" cua Shopify
                        : group.sourceOrderId
                          ? "shopping-bag"
                          : group.rows[0].contactType === "email"
                            ? "send"
                            : group.rows[0].contactType === "order_code"
                              ? "qr-code"  // ma don go tay
                              : "phone"
                    }
                    size={15}
                    color="var(--text-muted)"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div title={group.rawLabel} style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text-primary)", wordBreak: "break-word" }}>{group.label}</div>
                    {group.note ? <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>{group.note}</div> : null}
                  </div>
                  {group.marketplace ? (
                    <Badge
                      color={group.marketplace === "shopee" ? "#C2410C" : "#111827"}
                      bg={group.marketplace === "shopee" ? "rgba(194,65,12,0.12)" : "rgba(17,24,39,0.10)"}
                    >
                      {group.marketplace === "shopee" ? "Shopee" : group.marketplace === "tiktok" ? "TikTok" : group.marketplace}
                    </Badge>
                  ) : null}
                  <TypeSelect value={group.purchaseType} busy={typeBusyKey === group.key} onChange={(t) => changePurchaseType(group, t)} />
                  {group.claimedByUserId ? (
                    <Badge color="#1E9E5E" bg="rgba(30,158,94,0.12)">
                      Đã kích hoạt{group.claimedByName ? ` · ${group.claimedByName}` : ""}
                    </Badge>
                  ) : (
                    <Badge color="#8A93A3" bg="rgba(138,147,163,0.12)">Chưa sử dụng</Badge>
                  )}
                  <button onClick={() => setDeleteTarget(group)} style={{ border: "none", background: "none", cursor: "pointer", display: "flex" }}>
                    <Icon name="trash-2" size={16} color="var(--error)" />
                  </button>
                </div>
              ))
            )}
          </SectionCard>
        );
      })}

      {dismissTarget ? (
        <ConfirmModal
          title="Bỏ qua đơn này"
          message={
            `Bỏ "${dismissTarget.label}" khỏi hàng chờ? Đơn hàng vẫn còn trong hệ thống, ` +
            "nhưng dòng chờ duyệt bị xoá hẳn và sẽ không tự hiện lại — muốn cấp quyền sau thì phải thêm tay."
          }
          confirmLabel="Bỏ qua"
          busy={busyOrderId === dismissTarget.sourceOrderId}
          onConfirm={() => dismissOrder(dismissTarget)}
          onCancel={() => setDismissTarget(null)}
        />
      ) : null}

      {approveAllOpen ? (
        <ConfirmModal
          title="Duyệt toàn bộ hàng chờ"
          message={
            `Duyệt tất cả ${queueTotal} đơn đang chờ? Mọi SĐT/email/mã đơn trong đó sẽ kích hoạt được ngay, ` +
            "và khách nào đã có tài khoản sẽ được mở lộ trình lập tức. Đơn huỷ hoặc đơn thử nghiệm (nếu có) cũng được duyệt theo — " +
            "nên bỏ qua chúng trước nếu bạn muốn lọc."
          }
          confirmLabel="Duyệt tất cả"
          busy={approvingAll}
          onConfirm={confirmApproveAll}
          onCancel={() => setApproveAllOpen(false)}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmModal
          title="Xoá liên hệ kích hoạt"
          message={
            `Xoá "${deleteTarget.label}" khỏi danh sách kích hoạt của sản phẩm này?` +
            (deleteTarget.rows.length > 1 ? " Cả số điện thoại lẫn email của khách này đều bị xoá." : "") +
            (deleteTarget.claimedByUserId
              ? " Người dùng đã kích hoạt bằng liên hệ này vẫn giữ lộ trình hiện có; chỉ việc kích hoạt lại trong tương lai bị chặn."
              : " Liên hệ này sẽ không thể dùng để kích hoạt sản phẩm nữa.")
          }
          confirmLabel="Xoá"
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
