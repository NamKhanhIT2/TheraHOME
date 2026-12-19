"use client";

// "Voucher" (Thông báo › Voucher, admin only): give a group of customers a
// voucher code, announced by an inbox notification + push, which they enter
// in the app's order form. See src/lib/vouchers.ts and the migration
// TheraHOME-APP/supabase/migrations/202612102330_gift_vouchers.sql.
import { Fragment, useEffect, useRef, useState } from "react";
import { Badge, FieldLabel, GhostBtn, inputStyle, PillTabs, PrimaryBtn, SectionCard } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { pushToast } from "@/components/ui/Toast";
import { translateDrafts } from "@/lib/translate";
import {
  deleteVoucherCampaign,
  describeDiscount,
  fetchVoucherCampaigns,
  fetchVoucherProducts,
  fetchVoucherStoreItems,
  parseContactList,
  previewVoucherAudience,
  saveVoucherCampaign,
  setVoucherCampaignEnabled,
  voucherErrorMessage,
  VOUCHER_AUDIENCES,
  VOUCHER_MARKETS,
  type VoucherAudience,
  type VoucherCampaign,
  type VoucherDestination,
  type VoucherDiscountType,
  type VoucherMarket,
  type VoucherStoreItem,
} from "@/lib/vouchers";

const DAY = 24 * 60 * 60 * 1000;
const DISPATCH_GRACE_MS = 6 * 60 * 1000;

type LangKey = "vi" | "en" | "ms";
const LANGUAGE_TABS: Array<[LangKey, string]> = [["vi", "VN"], ["en", "EN"], ["ms", "MS"]];
const DISCOUNT_TABS: Array<[VoucherDiscountType, string]> = [["amount", "Giảm số tiền"], ["percent", "Giảm phần trăm"]];
type SendMode = "draft" | "now" | "later";
const SEND_TABS: Array<[SendMode, string]> = [["now", "Gửi ngay"], ["later", "Hẹn giờ"], ["draft", "Lưu nháp"]];

type Form = {
  id?: string;
  code: string;
  name: string;
  market: VoucherMarket;
  discountType: VoucherDiscountType;
  discountValue: string;
  maxDiscount: string;
  startsAt: string;
  expiresAt: string;
  audience: VoucherAudience;
  audienceProductId: string;
  contactsText: string;
  /** Empty = every product. */
  itemIds: string[];
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
  titleMs: string;
  bodyMs: string;
  destination: VoucherDestination;
  sendMode: SendMode;
  sendAt: string;
};

function localDateTime(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function formatDate(date: string) {
  return new Date(date).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "TH";
  for (let index = 0; index < 6; index += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
}

function emptyForm(): Form {
  const now = new Date();
  const end = new Date(now.getTime() + 7 * DAY);
  end.setHours(23, 59, 0, 0);
  return {
    code: randomCode(),
    name: "",
    market: "VN",
    discountType: "amount",
    discountValue: "",
    maxDiscount: "",
    startsAt: localDateTime(now),
    expiresAt: localDateTime(end),
    audience: "unactivated",
    audienceProductId: "",
    contactsText: "",
    itemIds: [],
    title: "",
    body: "",
    titleEn: "",
    bodyEn: "",
    titleMs: "",
    bodyMs: "",
    destination: "store",
    sendMode: "now",
    sendAt: localDateTime(new Date(now.getTime() + 60 * 60 * 1000)),
  };
}

function formFrom(campaign: VoucherCampaign): Form {
  return {
    id: campaign.id,
    code: campaign.code,
    name: campaign.name,
    market: campaign.market,
    discountType: campaign.discountType,
    discountValue: String(campaign.discountValue),
    maxDiscount: campaign.maxDiscount == null ? "" : String(campaign.maxDiscount),
    startsAt: localDateTime(new Date(campaign.startsAt)),
    expiresAt: localDateTime(new Date(campaign.expiresAt)),
    audience: campaign.audience,
    audienceProductId: campaign.audienceProductId ?? "",
    contactsText: campaign.audienceContacts.join("\n"),
    itemIds: campaign.itemIds,
    title: campaign.title,
    body: campaign.body,
    titleEn: campaign.titleEn ?? "",
    bodyEn: campaign.bodyEn ?? "",
    titleMs: campaign.titleMs ?? "",
    bodyMs: campaign.bodyMs ?? "",
    destination: campaign.destination,
    sendMode: campaign.sendAt ? "later" : "draft",
    sendAt: campaign.sendAt ? localDateTime(new Date(campaign.sendAt)) : localDateTime(new Date(Date.now() + 60 * 60 * 1000)),
  };
}

function amountOf(text: string): number {
  // The shorthand staff type in chat: "50k" = 50.000, "1tr" = 1.000.000.
  // Without it "50k" read as 50 and saved a 50đ voucher.
  const unit = /k\s*$/i.test(text.trim()) ? 1_000 : /(tr|triệu|m)\s*$/i.test(text.trim()) ? 1_000_000 : 1;
  const cleaned = text.replace(/[^\d.,]/g, "");
  // VN amounts are typed with dots as thousands separators (50.000).
  const value = Number(cleaned.replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", ".")) * unit;
  return cleaned && Number.isFinite(value) ? value : NaN;
}

function lastDay(expiresAt: Date) {
  const day = new Date(expiresAt.getTime() - 1000);
  return `${day.getDate()}/${day.getMonth() + 1}`;
}

const STATUS_META: Record<VoucherCampaign["status"], [string, string, string]> = {
  draft: ["Nháp", "var(--text-muted)", "var(--bg-card-alt)"],
  scheduled: ["Đã lên lịch", "var(--color-primary)", "var(--color-primary-tint-10)"],
  processing: ["Đang gửi", "var(--warning)", "var(--warning-tint)"],
  sent: ["Đã gửi", "var(--success)", "var(--success-tint)"],
};

export function VouchersView() {
  const [campaigns, setCampaigns] = useState<VoucherCampaign[] | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [products, setProducts] = useState<Array<{ id: string; name: string }>>([]);
  const [storeItems, setStoreItems] = useState<VoucherStoreItem[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [langTab, setLangTab] = useState<LangKey>("vi");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reach, setReach] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);

  function reload() {
    fetchVoucherCampaigns().then(setCampaigns).catch(() => pushToast("Không thể tải danh sách voucher"));
  }
  useEffect(reload, []);
  // The list only changes on its own when the dispatcher picks up a campaign
  // that has come due, so re-read it only then, and only while the tab is
  // being looked at. It used to re-read every 30 s regardless: 2.880 requests
  // a day for each console tab left open on this page (2026-12-16). Coming
  // back to the tab re-reads once, which also catches another staff member's edit.
  const campaignsRef = useRef<VoucherCampaign[] | null>(null);
  useEffect(() => {
    campaignsRef.current = campaigns;
  }, [campaigns]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (document.visibilityState !== "visible") return;
      const waiting = campaignsRef.current?.some(
        (campaign) => campaign.status === "processing" || (campaign.status === "scheduled" && campaign.enabled && campaign.sendAt != null && new Date(campaign.sendAt).getTime() <= now),
      );
      if (waiting) reload();
    }, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  useEffect(() => {
    fetchVoucherProducts().then(setProducts).catch(() => {});
    fetchVoucherStoreItems().then(setStoreItems).catch(() => pushToast("Không tải được danh sách sản phẩm"));
  }, []);

  /** "Miếng dán nóng … · Gel, Gối công thái học" — the names, in the order chosen. */
  function itemNames(ids: string[]): string[] {
    return ids.map((id) => storeItems.find((item) => item.id === id)?.name ?? id);
  }

  function update(patch: Partial<Form>) {
    setForm((current) => (current ? { ...current, ...patch } : current));
    if ("audience" in patch || "market" in patch || "audienceProductId" in patch || "contactsText" in patch) setReach(null);
  }

  function open(next: Form) {
    setForm(next);
    setLangTab("vi");
    setReach(null);
  }

  async function count() {
    if (!form || counting) return;
    setCounting(true);
    try {
      setReach(await previewVoucherAudience({
        market: form.market,
        audience: form.audience,
        audienceProductId: form.audienceProductId || null,
        audienceContacts: parseContactList(form.contactsText),
      }));
    } catch (error) {
      pushToast(voucherErrorMessage(error));
    } finally {
      setCounting(false);
    }
  }

  // A starting point for the notification, from the code, value and dates.
  // Plain offer wording only — no health claims (compliance).
  function suggestCopy() {
    if (!form) return;
    const value = amountOf(form.discountValue);
    const max = amountOf(form.maxDiscount);
    if (!(value > 0)) {
      pushToast("Hãy nhập mức giảm trước");
      return;
    }
    const discount = describeDiscount({
      discountType: form.discountType,
      discountValue: value,
      maxDiscount: form.discountType === "percent" && max > 0 ? max : null,
      market: form.market,
    }).replace("−", "");
    const until = lastDay(new Date(form.expiresAt));
    const code = form.code.trim().toUpperCase();
    const names = itemNames(form.itemIds);
    // The steps follow what the app's voucher card offers: a voucher for ONE
    // product has "Đặt ngay", which opens that product's order form with the
    // code applied; any other has "Dùng ngay" and the customer picks.
    const steps = names.length === 1
      ? `Cách đặt:\n1. Bấm vào thông báo này rồi bấm "Đặt ngay".\n2. Form đặt hàng mở sẵn ${names[0]}, mã đã được áp dụng.\n3. Điền họ tên, số điện thoại, địa chỉ nhận hàng rồi bấm "Gửi đơn đặt hàng".\nCSKH sẽ gọi xác nhận trước khi giao.`
      : `Cách đặt:\n1. Bấm vào thông báo này rồi bấm "Dùng ngay".\n2. Ở tab Sản Phẩm, chọn sản phẩm${names.length > 1 ? " được áp dụng" : ""} và bấm "Mua ngay", mã đã được điền sẵn.\n3. Điền họ tên, số điện thoại, địa chỉ nhận hàng rồi bấm "Gửi đơn đặt hàng".\nCSKH sẽ gọi xác nhận trước khi giao.`;
    const scope = names.length > 0 ? `khi đặt ${names.join(", ")}` : "cho mọi sản phẩm, kể cả Quà Tết,";
    const fullBody = `Mã ${code} giảm ${discount} ${scope} trong app, dùng đến hết ${until}.\n${steps}`;
    const shortBody = `Mã ${code} giảm ${discount} ${scope} trong app, dùng đến hết ${until}. Bấm vào thông báo này để đặt hàng với mã đã áp dụng.`;
    const title = names.length === 1 ? `TheraHOME tặng bạn voucher ${discount} cho ${names[0]}` : `TheraHOME tặng bạn voucher giảm ${discount}`;
    update({
      title: title.length <= 120 ? title : `TheraHOME tặng bạn voucher giảm ${discount}`,
      body: fullBody.length <= 500 ? fullBody : shortBody.slice(0, 500),
      titleEn: "",
      bodyEn: "",
      titleMs: "",
      bodyMs: "",
    });
  }

  async function save() {
    if (!form || saving) return;
    const code = form.code.replace(/\s+/g, "").toUpperCase();
    const value = amountOf(form.discountValue);
    const max = form.maxDiscount.trim() ? amountOf(form.maxDiscount) : null;
    const startsAt = new Date(form.startsAt);
    const expiresAt = new Date(form.expiresAt);
    const contacts = parseContactList(form.contactsText);
    const sendAt = form.sendMode === "now" ? new Date() : form.sendMode === "later" ? new Date(form.sendAt) : null;

    if (!/^[A-Z0-9]{4,20}$/.test(code)) return pushToast("Mã voucher gồm 4–20 chữ in hoa hoặc số, không dấu");
    if (!form.name.trim()) return pushToast("Hãy đặt tên đợt (chỉ admin thấy)");
    if (!(value > 0) || (form.discountType === "percent" && value > 100)) return pushToast("Mức giảm không hợp lệ");
    if (max != null && !(max > 0)) return pushToast("Mức giảm tối đa không hợp lệ");
    // Under 1.000đ is a typo, not an offer ("50" meant 50.000).
    if (form.market === "VN" && form.discountType === "amount" && value < 1000) return pushToast("Số tiền giảm dưới 1.000đ, có gõ thiếu số 0 không? Ví dụ 50000 hoặc 50k");
    if (form.market === "VN" && max != null && max < 1000) return pushToast("Mức giảm tối đa dưới 1.000đ, có gõ thiếu số 0 không?");
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(expiresAt.getTime()) || expiresAt <= startsAt || expiresAt.getTime() <= Date.now()) {
      return pushToast("Ngày hết hạn phải sau ngày bắt đầu và sau hiện tại");
    }
    if (form.audience === "contacts" && contacts.length === 0) return pushToast("Hãy dán danh sách SĐT/email, mỗi dòng một người");
    if (form.itemIds.some((id) => storeItems.find((item) => item.id === id)?.market !== form.market)) {
      return pushToast("Có sản phẩm đã chọn không thuộc thị trường này, hãy chọn lại");
    }
    if (!form.title.trim() || !form.body.trim()) return pushToast("Hãy nhập tiêu đề và nội dung thông báo tiếng Việt");
    if (sendAt && (Number.isNaN(sendAt.getTime()) || sendAt > expiresAt)) return pushToast("Thời điểm gửi phải trước ngày hết hạn");
    if (form.sendMode === "later" && sendAt && sendAt.getTime() < Date.now() - 60_000) return pushToast("Hãy chọn giờ gửi ở tương lai, hoặc chọn Gửi ngay");
    // Notified before the code works, the customer's first try says "chưa
    // đến ngày dùng".
    if (sendAt && sendAt.getTime() < startsAt.getTime() - 60_000) return pushToast("Thông báo sẽ đến trước ngày bắt đầu, khách chưa dùng được mã. Hãy lùi giờ gửi hoặc đổi ngày bắt đầu");

    setSaving(true);
    try {
      // Same as Upsale: EN/MS left empty get a machine draft; a translator
      // failure saves with what exists (those customers see the VN copy).
      let titleEn = form.titleEn.trim();
      let bodyEn = form.bodyEn.trim();
      let titleMs = form.titleMs.trim();
      let bodyMs = form.bodyMs.trim();
      let draftNote = "";
      if (!titleEn || !bodyEn || !titleMs || !bodyMs) {
        const drafts = await translateDrafts({ t: form.title.trim(), b: form.body.trim() });
        if (drafts) {
          titleEn ||= drafts.en.t ?? "";
          bodyEn ||= drafts.en.b ?? "";
          titleMs ||= drafts.ms.t ?? "";
          bodyMs ||= drafts.ms.b ?? "";
          draftNote = " · đã tự dịch nháp EN/MS";
        } else {
          draftNote = " · dịch nháp EN/MS lỗi, khách EN/MS sẽ thấy bản VN";
        }
      }
      await saveVoucherCampaign({
        id: form.id,
        code,
        name: form.name.trim(),
        market: form.market,
        discountType: form.discountType,
        discountValue: value,
        maxDiscount: form.discountType === "percent" ? max : null,
        startsAt: startsAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        audience: form.audience,
        audienceProductId: form.audienceProductId || null,
        audienceContacts: contacts,
        itemIds: form.itemIds,
        title: form.title.trim(),
        body: form.body.trim(),
        titleEn,
        bodyEn,
        titleMs,
        bodyMs,
        destination: form.destination,
        sendAt: sendAt ? sendAt.toISOString() : null,
      });
      setForm(null);
      pushToast(
        (form.sendMode === "draft" ? "Đã lưu nháp voucher" : form.sendMode === "now" ? "Voucher sẽ được gửi trong vòng 5 phút" : "Đã hẹn giờ gửi voucher") + draftNote,
      );
      reload();
    } catch (error) {
      pushToast(voucherErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function toggle(campaign: VoucherCampaign) {
    if (busyId) return;
    setBusyId(campaign.id);
    try {
      await setVoucherCampaignEnabled(campaign.id, !campaign.enabled);
      pushToast(campaign.enabled ? `Đã tắt mã ${campaign.code}: khách không dùng được nữa` : `Đã bật lại mã ${campaign.code}`);
      reload();
    } catch (error) {
      pushToast(voucherErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(campaign: VoucherCampaign) {
    if (busyId) return;
    if (!window.confirm(`Xóa đợt voucher ${campaign.code}? Đợt này chưa gửi cho ai.`)) return;
    setBusyId(campaign.id);
    try {
      await deleteVoucherCampaign(campaign.id);
      pushToast("Đã xóa đợt voucher");
      reload();
    } catch (error) {
      pushToast(voucherErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  const live = campaigns?.filter((item) => item.enabled && item.status === "sent" && new Date(item.expiresAt).getTime() > clock).length;
  const granted = campaigns?.reduce((total, item) => total + item.granted, 0);
  const used = campaigns?.reduce((total, item) => total + item.used, 0);
  const editable = form ? !form.id || campaigns?.find((item) => item.id === form.id)?.status === "draft" || campaigns?.find((item) => item.id === form.id)?.status === "scheduled" : false;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 20 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary)" }}>Voucher</div>
          <div style={{ color: "var(--text-secondary)", fontSize: 13.5, marginTop: 5, maxWidth: 680 }}>
            Tặng mã giảm giá cho một nhóm khách, báo bằng thông báo trong app và push. Khách nhập mã (hoặc bấm chọn) ở form đặt hàng; dùng cho mọi sản phẩm kể cả Quà Tết, hoặc chỉ những sản phẩm được chọn. Mỗi đơn một voucher, mỗi khách dùng một lần.
          </div>
        </div>
        <PrimaryBtn icon="plus" onClick={() => open(emptyForm())}>Tạo voucher</PrimaryBtn>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
        <Metric icon="gift" label="Mã đang dùng được" value={live ?? "—"} color="var(--color-primary)" bg="var(--color-primary-tint-10)" />
        <Metric icon="send" label="Khách đã nhận voucher" value={granted ?? "—"} color="var(--warning)" bg="var(--warning-tint)" />
        <Metric icon="shopping-bag" label="Đơn đã dùng voucher" value={used ?? "—"} color="var(--success)" bg="var(--success-tint)" />
      </div>

      <SectionCard title="Các đợt voucher" action={<GhostBtn onClick={reload}>Làm mới</GhostBtn>}>
        {campaigns === null ? <div style={{ padding: 20, color: "var(--text-secondary)" }}>Đang tải...</div> : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--text-muted)", fontSize: 12, textTransform: "uppercase" }}>
                <th style={{ padding: "0 8px 10px" }}>Mã</th>
                <th style={{ padding: "0 8px 10px" }}>Giảm</th>
                <th style={{ padding: "0 8px 10px" }}>Nhóm khách</th>
                <th style={{ padding: "0 8px 10px" }}>Hiệu lực</th>
                <th style={{ padding: "0 8px 10px" }}>Trạng thái</th>
                <th style={{ padding: "0 8px 10px" }}>Đã dùng</th>
                <th style={{ padding: "0 8px 10px", textAlign: "right" }}> </th>
              </tr>
            </thead>
            <tbody>
              {campaigns.length === 0 ? <tr><td colSpan={7} style={{ padding: "24px 8px", color: "var(--text-muted)" }}>Chưa có đợt voucher nào.</td></tr> : null}
              {campaigns.map((campaign) => {
                const expired = new Date(campaign.expiresAt).getTime() <= clock;
                const overdue = campaign.status === "scheduled" && campaign.sendAt != null && new Date(campaign.sendAt).getTime() < clock - DISPATCH_GRACE_MS;
                const [label, color, bg] = !campaign.enabled
                  ? ["Đã tắt", "var(--error)", "var(--error-tint)"]
                  : overdue
                    ? ["Quá hạn · kiểm tra Cron", "var(--error)", "var(--error-tint)"]
                    : expired
                      ? ["Hết hạn", "var(--text-muted)", "var(--bg-card-alt)"]
                      : STATUS_META[campaign.status];
                const audience = VOUCHER_AUDIENCES.find(([key]) => key === campaign.audience)?.[1] ?? campaign.audience;
                const product = campaign.audienceProductId ? products.find((item) => item.id === campaign.audienceProductId)?.name ?? campaign.audienceProductId : null;
                return <tr key={campaign.id} style={{ borderTop: "1px solid var(--divider)" }}>
                  <td style={{ padding: "12px 8px", maxWidth: 260 }}>
                    <div style={{ color: "var(--text-primary)", fontWeight: 700, letterSpacing: 0.5 }}>{campaign.code}</div>
                    <div style={{ color: "var(--text-secondary)", fontSize: 12.5, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{campaign.name}</div>
                  </td>
                  <td style={{ padding: "12px 8px", color: "var(--text-primary)", maxWidth: 220 }}>
                    <div style={{ whiteSpace: "nowrap" }}>{describeDiscount(campaign)}</div>
                    <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 3 }}>
                      {campaign.itemIds.length > 0 ? itemNames(campaign.itemIds).join(", ") : "Mọi sản phẩm"}
                    </div>
                  </td>
                  <td style={{ padding: "12px 8px", color: "var(--text-secondary)" }}>
                    {campaign.audience === "contacts" ? `${campaign.audienceContacts.length} SĐT/email` : audience}
                    {product ? ` · ${product}` : ""}
                    {campaign.market !== "VN" ? ` · ${campaign.market}` : ""}
                  </td>
                  <td style={{ padding: "12px 8px", color: "var(--text-secondary)", whiteSpace: "nowrap", fontSize: 12.5 }}>
                    {formatDate(campaign.startsAt)}<br />→ {formatDate(campaign.expiresAt)}
                  </td>
                  <td style={{ padding: "12px 8px" }}>
                    <Badge color={color} bg={bg}>{label}</Badge>
                    <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 4 }}>
                      {campaign.status === "sent" && campaign.sentAt
                        ? `Gửi ${formatDate(campaign.sentAt)} · ${campaign.recipientCount ?? campaign.granted} khách`
                        : campaign.sendAt ? `Gửi lúc ${formatDate(campaign.sendAt)}` : "Chưa hẹn giờ gửi"}
                    </div>
                  </td>
                  <td style={{ padding: "12px 8px", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                    <div style={{ color: "var(--text-primary)", fontWeight: 700 }}>{campaign.used} / {campaign.granted}</div>
                    {campaign.used > 0 ? <div style={{ fontSize: 12 }}>giảm {Math.round(campaign.discountTotal).toLocaleString("vi-VN")}{campaign.market === "VN" ? "đ" : ""}</div> : null}
                  </td>
                  <td style={{ padding: "12px 8px", textAlign: "right", whiteSpace: "nowrap" }}>
                    {campaign.status === "draft" || campaign.status === "scheduled" ? (
                      <Fragment>
                        <GhostBtn onClick={() => open(formFrom(campaign))}>Sửa</GhostBtn>
                        <GhostBtn onClick={() => remove(campaign)} color="var(--error)" disabled={busyId === campaign.id}>Xóa</GhostBtn>
                      </Fragment>
                    ) : (
                      <GhostBtn onClick={() => toggle(campaign)} color={campaign.enabled ? "var(--error)" : undefined} disabled={busyId === campaign.id}>
                        {campaign.enabled ? "Tắt mã" : "Bật lại"}
                      </GhostBtn>
                    )}
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        )}
      </SectionCard>

      {form ? <Modal
        title={form.id ? `Sửa voucher ${form.code}` : "Tạo voucher"}
        width={640}
        onClose={() => setForm(null)}
        footer={<Fragment>
          <GhostBtn onClick={() => setForm(null)}>Hủy</GhostBtn>
          <PrimaryBtn onClick={save} disabled={saving || !editable}>
            {saving ? "Đang lưu..." : form.sendMode === "draft" ? "Lưu nháp" : form.sendMode === "now" ? "Lưu và gửi" : "Lưu và hẹn giờ"}
          </PrimaryBtn>
        </Fragment>}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 9, background: "var(--color-primary-tint-10)", padding: "10px 12px", borderRadius: 10, color: "var(--color-primary)", fontSize: 12.5, lineHeight: 1.45, marginBottom: 16 }}>
          <Icon name="gift" size={17} color="var(--color-primary)" />
          <span>Chỉ khách trong nhóm đã chọn dùng được mã (mỗi người một lần). Sau khi gửi, đợt này không sửa được nữa, chỉ có thể tắt mã. Một đơn chỉ dùng một ưu đãi: voucher thay cho ưu đãi giới thiệu bạn bè.</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <FieldLabel>Tên đợt (chỉ admin thấy)</FieldLabel>
            <input value={form.name} maxLength={80} onChange={(event) => update({ name: event.target.value })} placeholder="Ví dụ: Tặng khách chưa kích hoạt T12" style={inputStyle} />
          </div>
          <div>
            <FieldLabel>Mã voucher</FieldLabel>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={form.code} maxLength={20} onChange={(event) => update({ code: event.target.value.replace(/\s+/g, "").toUpperCase() })} style={{ ...inputStyle, letterSpacing: 1, fontWeight: 700 }} />
              <GhostBtn onClick={() => update({ code: randomCode() })}>Đổi</GhostBtn>
            </div>
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <FieldLabel>Mức giảm</FieldLabel>
          <PillTabs options={DISCOUNT_TABS} value={form.discountType} onChange={(discountType) => update({ discountType })} marginBottom={10} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <input
              value={form.discountValue}
              inputMode="decimal"
              onChange={(event) => update({ discountValue: event.target.value })}
              placeholder={form.discountType === "amount" ? (form.market === "VN" ? "Số tiền, ví dụ 50000" : "Số tiền, ví dụ 5") : "Phần trăm, ví dụ 10"}
              style={inputStyle}
            />
            {form.discountType === "percent" ? (
              <input value={form.maxDiscount} inputMode="decimal" onChange={(event) => update({ maxDiscount: event.target.value })} placeholder="Giảm tối đa (để trống = không giới hạn)" style={inputStyle} />
            ) : <div />}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 14 }}>
          <div>
            <FieldLabel>Thị trường</FieldLabel>
            <select
              value={form.market}
              onChange={(event) => {
                const market = event.target.value as VoucherMarket;
                update({ market, itemIds: form.itemIds.filter((id) => storeItems.find((item) => item.id === id)?.market === market) });
              }}
              style={inputStyle}
            >
              {VOUCHER_MARKETS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          <div>
            <FieldLabel>Bắt đầu</FieldLabel>
            <input type="datetime-local" value={form.startsAt} onChange={(event) => update({ startsAt: event.target.value })} style={inputStyle} />
          </div>
          <div>
            <FieldLabel>Hết hạn</FieldLabel>
            <input type="datetime-local" value={form.expiresAt} onChange={(event) => update({ expiresAt: event.target.value })} style={inputStyle} />
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <FieldLabel>Áp dụng cho sản phẩm</FieldLabel>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "var(--text-primary)", padding: "4px 0" }}>
            <input type="checkbox" checked={form.itemIds.length === 0} onChange={() => update({ itemIds: [] })} />
            Mọi sản phẩm (kể cả Quà Tết)
          </label>
          {storeItems.filter((item) => item.market === form.market).map((item) => (
            <label key={item.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "var(--text-primary)", padding: "4px 0" }}>
              <input
                type="checkbox"
                checked={form.itemIds.includes(item.id)}
                onChange={(event) => update({
                  itemIds: event.target.checked ? [...form.itemIds, item.id] : form.itemIds.filter((id) => id !== item.id),
                })}
              />
              {item.name}
            </label>
          ))}
          <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
            Chọn đúng một sản phẩm thì thẻ voucher trong app có nút &quot;Đặt ngay&quot; mở thẳng form đặt sản phẩm đó, mã đã áp dụng. Đơn Quà Tết của sản phẩm đã chọn cũng được dùng mã.
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <FieldLabel>Nhóm khách nhận</FieldLabel>
          <select value={form.audience} onChange={(event) => update({ audience: event.target.value as VoucherAudience })} style={inputStyle}>
            {VOUCHER_AUDIENCES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          {form.audience === "activated" ? (
            <select value={form.audienceProductId} onChange={(event) => update({ audienceProductId: event.target.value })} style={{ ...inputStyle, marginTop: 8 }}>
              <option value="">Mọi máy</option>
              {products.map((product) => <option key={product.id} value={product.id}>Chủ máy {product.name.split("·")[1]?.trim() ?? product.name}</option>)}
            </select>
          ) : null}
          {form.audience === "contacts" ? (
            <textarea
              value={form.contactsText}
              onChange={(event) => update({ contactsText: event.target.value })}
              placeholder={"Mỗi dòng một SĐT hoặc email, ví dụ:\n0912345678\nkhach@gmail.com"}
              style={{ ...inputStyle, minHeight: 96, resize: "vertical", marginTop: 8, fontFamily: "var(--font-family)" }}
            />
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, fontSize: 12.5, color: "var(--text-secondary)" }}>
            <GhostBtn onClick={count} disabled={counting}>{counting ? "Đang đếm..." : "Đếm số khách"}</GhostBtn>
            {reach != null ? <span><b style={{ color: "var(--text-primary)" }}>{reach.toLocaleString("vi-VN")}</b> khách sẽ nhận (tính tại thời điểm này)</span> : null}
            {form.audience === "contacts" ? <span>SĐT/email phải khớp với tài khoản trong app.</span> : null}
            {form.audience === "on_activation" ? <span>Lúc gửi không ai nhận: mỗi khách nhận voucher ngay khi kích hoạt máy lần đầu, trong thời gian voucher còn hạn.</span> : null}
          </div>
          <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 6, lineHeight: 1.45 }}>
            Danh sách được chốt lúc gửi. Tài khoản nội bộ (admin, CSKH, tester) chỉ nhận khi có trong danh sách SĐT/email.
          </div>
        </div>

        <div style={{ marginTop: 16, borderTop: "1px solid var(--divider)", paddingTop: 14 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <FieldLabel>Thông báo gửi cho khách</FieldLabel>
            <GhostBtn onClick={suggestCopy}>Điền nội dung gợi ý</GhostBtn>
          </div>
          <PillTabs options={LANGUAGE_TABS} value={langTab} onChange={setLangTab} />
          {(() => {
            const titleKey = langTab === "vi" ? "title" : langTab === "en" ? "titleEn" : "titleMs";
            const bodyKey = langTab === "vi" ? "body" : langTab === "en" ? "bodyEn" : "bodyMs";
            return (
              <Fragment>
                <FieldLabel>Tiêu đề {langTab !== "vi" ? "(để trống = tự dịch khi lưu)" : ""}</FieldLabel>
                <input value={form[titleKey]} maxLength={120} onChange={(event) => update({ [titleKey]: event.target.value })} placeholder="Ví dụ: TheraHOME tặng bạn voucher 50.000đ" style={{ ...inputStyle, marginBottom: 12 }} />
                <FieldLabel>Nội dung {langTab !== "vi" ? "(để trống = tự dịch khi lưu)" : ""}</FieldLabel>
                <textarea value={form[bodyKey]} maxLength={500} onChange={(event) => update({ [bodyKey]: event.target.value })} placeholder="Nên ghi rõ mã, mức giảm và hạn dùng." style={{ ...inputStyle, minHeight: 76, resize: "vertical" }} />
              </Fragment>
            );
          })()}
          {/* No destination to choose: tapping a voucher notification always
              opens that voucher's card in the app's Store (owner, 2026-12-10).
              `destination` stays "store" for builds older than that card. */}
          <div style={{ color: "var(--text-secondary)", fontSize: 12.5, marginTop: 10 }}>
            Khách bấm thông báo sẽ mở thẻ voucher trong Cửa hàng, có đủ nội dung thông báo này. Voucher cho một sản phẩm: nút &quot;Đặt ngay&quot; mở form đặt sản phẩm đó với mã đã áp dụng. Voucher khác: nút &quot;Dùng ngay&quot;, mã được điền sẵn khi khách đặt hàng.
          </div>
          <div style={{ marginTop: 12 }}>
            <div>
              <FieldLabel>Gửi</FieldLabel>
              <PillTabs options={SEND_TABS} value={form.sendMode} onChange={(sendMode) => update({ sendMode })} marginBottom={8} />
              {form.sendMode === "later" ? (
                <input type="datetime-local" min={localDateTime(new Date())} value={form.sendAt} onChange={(event) => update({ sendAt: event.target.value })} style={inputStyle} />
              ) : null}
            </div>
          </div>
        </div>
      </Modal> : null}
    </div>
  );
}

function Metric({ icon, label, value, color, bg }: { icon: string; label: string; value: number | string; color: string; bg: string }) {
  return <div style={{ background: "var(--bg-card)", borderRadius: 14, boxShadow: "var(--shadow-card)", padding: "15px 16px", display: "flex", alignItems: "center", gap: 12 }}>
    <div style={{ width: 38, height: 38, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 11, background: bg }}><Icon name={icon} size={18} color={color} /></div>
    <div><div style={{ fontWeight: 700, fontSize: 19, color: "var(--text-primary)" }}>{value}</div><div style={{ color: "var(--text-secondary)", fontSize: 12 }}>{label}</div></div>
  </div>;
}
