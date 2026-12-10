"use client";

// "Popup quà tặng" — manage the app's store campaigns: the popup copy and
// picture, the gift products and their prices, the dates, where it shows,
// and the on/off switch (owner, 2026-12-10). Data layer and the rules on what
// reaches which app build: src/lib/storeCampaigns.ts.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Badge, FieldLabel, GhostBtn, inputStyle, PrimaryBtn, SectionCard } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { pushToast } from "@/components/ui/Toast";
import { uploadStoreCampaignImage } from "@/lib/db";
import {
  CAMPAIGN_MARKETS,
  campaignErrorMessage,
  campaignStatus,
  fetchCampaignCatalog,
  fetchStoreCampaignsAdmin,
  formatCampaignPrice,
  saveStoreCampaign,
  setStoreCampaignEnabled,
  shadowedCampaignIds,
  type CampaignCatalogItem,
  type CampaignMarket,
  type CampaignStatus,
  type StoreCampaignAdmin,
} from "@/lib/storeCampaigns";

const DAY = 24 * 60 * 60 * 1000;
/** Shown in the preview when the campaign has no picture of its own: the
 * same file the app bundles (assets/store/campaign-tet-2027.jpg). */
const DEFAULT_IMAGE = "/campaigns/default-tet-2027.jpg";

const STATUS_META: Record<CampaignStatus, [string, string, string]> = {
  live: ["Đang hiển thị", "var(--success)", "var(--success-tint)"],
  scheduled: ["Sắp chạy", "var(--color-primary)", "var(--color-primary-tint-10)"],
  ended: ["Đã kết thúc", "var(--text-muted)", "var(--bg-card-alt)"],
  off: ["Đang tắt", "var(--warning)", "var(--warning-tint)"],
};

function localInput(iso: string): string {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** The last day an offer is good for: the day before ends_at when it ends at
 * midnight, which is how "đến hết ngày 27/01" is stored (ends 28/01 00:00). */
function lastDay(endsAt: string): string {
  return formatDay(new Date(new Date(endsAt).getTime() - 1).toISOString());
}

function daysBetween(startsAt: string, endsAt: string): number {
  return Math.max(1, Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / DAY));
}

function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function blankCampaign(): StoreCampaignAdmin {
  const start = startOfToday();
  const end = new Date(start.getTime() + 14 * DAY);
  return {
    id: "",
    market: "VN",
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    priceLabel: "",
    items: [],
    eyebrow: "",
    title: "",
    body: "",
    note: `Ưu đãi đến hết ngày ${lastDay(end.toISOString())}`,
    cta: "Đặt hàng",
    imageUrl: null,
    enabled: false,
    showStorePopup: true,
    showStoreTag: true,
    showRoadmap: true,
    roadmapFromDay: 3,
    updatedAt: null,
  };
}

function placementSummary(c: StoreCampaignAdmin): string {
  const parts: string[] = [];
  if (c.showStorePopup) parts.push("Cửa hàng (mỗi lần vào)");
  if (c.showStoreTag) parts.push("Thẻ cạnh sản phẩm");
  if (c.showRoadmap) parts.push(`Lộ trình từ ngày ${c.roadmapFromDay}`);
  return parts.length ? parts.join(" · ") : "Không hiển thị ở đâu";
}

function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (next: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      style={{
        width: 42,
        height: 24,
        borderRadius: 999,
        border: "none",
        padding: 3,
        background: on ? "var(--success)" : "var(--border-input)",
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.6 : 1,
        display: "flex",
        justifyContent: on ? "flex-end" : "flex-start",
        transition: "background 0.15s",
        flexShrink: 0,
      }}
    >
      <span style={{ width: 18, height: 18, borderRadius: 999, background: "var(--bg-card)", boxShadow: "var(--shadow-card)" }} />
    </button>
  );
}

export function StoreCampaignsView() {
  const [campaigns, setCampaigns] = useState<StoreCampaignAdmin[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ draft: StoreCampaignAdmin; isNew: boolean } | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  // The moment the list was loaded: statuses ("Đang hiển thị", "Sắp chạy"…)
  // are read against it, not against a clock that moves while rendering.
  const [now, setNow] = useState(0);

  function reload() {
    fetchStoreCampaignsAdmin()
      .then((rows) => {
        setNow(Date.now());
        setCampaigns(rows);
        setLoadError(null);
      })
      .catch((error) => setLoadError(campaignErrorMessage(error)));
  }
  useEffect(reload, []);

  const shadowed = useMemo(() => shadowedCampaignIds(campaigns ?? [], now), [campaigns, now]);

  async function toggle(c: StoreCampaignAdmin, enabled: boolean) {
    setToggling(c.id);
    try {
      const saved = await setStoreCampaignEnabled(c.id, enabled);
      setCampaigns((rows) => (rows ?? []).map((row) => (row.id === saved.id ? saved : row)));
      pushToast(enabled ? "Đã bật popup" : "Đã tắt popup — app sẽ ẩn ngay lần tải tiếp theo");
    } catch (error) {
      pushToast(campaignErrorMessage(error));
    } finally {
      setToggling(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <SectionCard
        title="Popup quà tặng"
        action={<PrimaryBtn icon="plus" onClick={() => setEditing({ draft: blankCampaign(), isNew: true })}>Tạo chiến dịch</PrimaryBtn>}
      >
        <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 16 }}>
          Ưu đãi có giá riêng cho vài sản phẩm, kèm popup giới thiệu trong app. Nội dung, ảnh, giá, ngày chạy và nút bật/tắt
          có hiệu lực ngay trên app. Phần <b>vị trí hiển thị</b> chỉ có hiệu lực với bản cập nhật app phát hành sau ngày
          10/12/2026; bản cũ hơn vẫn hiện ở cả ba chỗ. Mỗi thị trường chỉ hiện <b>một</b> chiến dịch: chiến dịch đang chạy
          bắt đầu muộn nhất.
        </div>

        {loadError ? (
          <div style={{ padding: 14, borderRadius: 12, background: "var(--error-tint)", color: "var(--error)", fontSize: 13 }}>{loadError}</div>
        ) : campaigns === null ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Đang tải…</div>
        ) : campaigns.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có chiến dịch nào.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {campaigns.map((c) => {
              const status = campaignStatus(c, now);
              const [label, color, bg] = STATUS_META[status];
              return (
                <div
                  key={c.id}
                  style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, padding: 12, borderRadius: 14, border: "1px solid var(--border-light)", background: "var(--bg-card)" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.imageUrl || DEFAULT_IMAGE} alt="" style={{ width: 88, height: 60, objectFit: "cover", borderRadius: 10, flexShrink: 0 }} />
                  <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700, fontSize: 14.5, color: "var(--text-primary)" }}>{c.title}</span>
                      <Badge color={color} bg={bg}>{label}</Badge>
                      {shadowed.has(c.id) ? <Badge color="var(--warning)" bg="var(--warning-tint)">Bị chiến dịch mới hơn che</Badge> : null}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>
                      {c.priceLabel} · {CAMPAIGN_MARKETS.find(([m]) => m === c.market)?.[1]} · {formatDay(c.startsAt)} → {lastDay(c.endsAt)} ({daysBetween(c.startsAt, c.endsAt)} ngày)
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                      {c.items.map((item) => `${item.label || item.itemId}: ${formatCampaignPrice(item.price, c.market)}`).join(" · ")}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>Hiện ở: {placementSummary(c)}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: "auto" }}>
                    <Switch on={c.enabled} disabled={toggling === c.id} label={c.enabled ? "Tắt popup" : "Bật popup"} onChange={(next) => toggle(c, next)} />
                    <GhostBtn onClick={() => setEditing({ draft: { ...c, items: c.items.map((i) => ({ ...i })) }, isNew: false })}>Sửa</GhostBtn>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {editing ? (
        <CampaignEditor
          initial={editing.draft}
          isNew={editing.isNew}
          takenIds={new Set((campaigns ?? []).map((c) => c.id))}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setCampaigns((rows) => {
              const list = rows ?? [];
              const exists = list.some((row) => row.id === saved.id);
              const next = exists ? list.map((row) => (row.id === saved.id ? saved : row)) : [saved, ...list];
              return next.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
            });
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingBottom: 16, borderBottom: "1px solid var(--divider)" }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text-primary)" }}>{title}</div>
        {hint ? <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.5 }}>{hint}</div> : null}
      </div>
      {children}
    </div>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5, color: "var(--text-primary)", cursor: "pointer" }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 16, height: 16, accentColor: "var(--color-primary)" }} />
      <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>{children}</span>
    </label>
  );
}

function CampaignEditor({
  initial,
  isNew,
  takenIds,
  onClose,
  onSaved,
}: {
  initial: StoreCampaignAdmin;
  isNew: boolean;
  takenIds: Set<string>;
  onClose: () => void;
  onSaved: (saved: StoreCampaignAdmin) => void;
}) {
  const [draft, setDraft] = useState<StoreCampaignAdmin>(initial);
  // Keyed by market so a market switch reads as "loading" without clearing
  // state inside the effect.
  const [catalogFor, setCatalogFor] = useState<{ market: CampaignMarket; items: CampaignCatalogItem[] } | null>(null);
  const catalog = catalogFor?.market === draft.market ? catalogFor.items : null;
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewItem, setPreviewItem] = useState(0);

  useEffect(() => {
    let live = true;
    const market = draft.market;
    fetchCampaignCatalog(market)
      .then((items) => {
        if (live) setCatalogFor({ market, items });
      })
      .catch((error) => pushToast(campaignErrorMessage(error)));
    return () => {
      live = false;
    };
  }, [draft.market]);

  function patch(next: Partial<StoreCampaignAdmin>) {
    setDraft((d) => ({ ...d, ...next }));
  }

  const days = daysBetween(draft.startsAt, draft.endsAt);
  const catalogById = useMemo(() => new Map((catalog ?? []).map((item) => [item.id, item])), [catalog]);
  const campaignId = isNew ? `${slug(draft.priceLabel) || "uu-dai"}-${draft.market.toLowerCase()}-${localInput(draft.startsAt).slice(0, 10).replace(/-/g, "")}` : draft.id;

  const priceProblems = draft.items.flatMap((item) => {
    const base = catalogById.get(item.itemId);
    if (!base) return [];
    if (!(item.price > 0)) return [`${item.label || base.name}: chưa có giá ưu đãi`];
    if (base.listPrice !== null && item.price >= base.listPrice) {
      return [`${item.label || base.name}: giá ưu đãi phải thấp hơn giá niêm yết ${base.priceText}, nếu không đơn sẽ bị từ chối`];
    }
    return [];
  });

  function setStart(value: string) {
    const iso = fromLocalInput(value);
    if (!iso) return;
    patch({ startsAt: iso, endsAt: new Date(new Date(iso).getTime() + days * DAY).toISOString() });
  }

  function setEnd(value: string) {
    const iso = fromLocalInput(value);
    if (iso) patch({ endsAt: iso });
  }

  function setDays(value: number) {
    if (!Number.isFinite(value) || value < 1) return;
    patch({ endsAt: new Date(new Date(draft.startsAt).getTime() + Math.round(value) * DAY).toISOString() });
  }

  function updateItem(index: number, next: Partial<StoreCampaignAdmin["items"][number]>) {
    setDraft((d) => ({ ...d, items: d.items.map((item, i) => (i === index ? { ...item, ...next } : item)) }));
  }

  async function uploadImage(file: File) {
    setUploading(true);
    try {
      const url = await uploadStoreCampaignImage(campaignId, file);
      patch({ imageUrl: url });
    } catch (error) {
      pushToast(campaignErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (saving) return;
    if (!draft.priceLabel.trim() || !draft.title.trim() || !draft.cta.trim()) {
      pushToast("Hãy nhập tên ưu đãi, tiêu đề và chữ trên nút");
      return;
    }
    if (draft.items.length === 0 || draft.items.some((item) => !item.itemId)) {
      pushToast("Hãy chọn ít nhất một sản phẩm");
      return;
    }
    if (priceProblems.length) {
      pushToast(priceProblems[0]);
      return;
    }
    if (new Date(draft.endsAt).getTime() <= new Date(draft.startsAt).getTime()) {
      pushToast("Ngày kết thúc phải sau ngày bắt đầu");
      return;
    }
    if (isNew && takenIds.has(campaignId)) {
      pushToast("Đã có chiến dịch cùng tên, cùng ngày bắt đầu — đổi tên ưu đãi hoặc ngày bắt đầu");
      return;
    }
    setSaving(true);
    try {
      const saved = await saveStoreCampaign({ ...draft, id: campaignId });
      pushToast(isNew ? "Đã tạo chiến dịch" : "Đã lưu — app nhận nội dung mới ở lần tải tiếp theo");
      onSaved(saved);
    } catch (error) {
      pushToast(campaignErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const unusedCatalog = (catalog ?? []).filter((item) => !draft.items.some((entry) => entry.itemId === item.id));

  return (
    <Modal
      title={isNew ? "Tạo chiến dịch popup" : "Sửa chiến dịch popup"}
      onClose={onClose}
      width={1040}
      footer={
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, width: "100%" }}>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Mã: {campaignId}</div>
          <div style={{ display: "flex", gap: 10 }}>
            <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
            <PrimaryBtn onClick={save} disabled={saving || uploading}>{saving ? "Đang lưu…" : "Lưu"}</PrimaryBtn>
          </div>
        </div>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 360px", gap: 24, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Section title="Bật / tắt và thời gian" hint="Tắt là app ẩn popup, thẻ và giá ưu đãi ngay ở lần tải tiếp theo; đơn đặt theo giá ưu đãi cũng bị từ chối.">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Switch on={draft.enabled} onChange={(next) => patch({ enabled: next })} label="Bật chiến dịch" />
              <span style={{ fontSize: 13.5, fontWeight: 600, color: draft.enabled ? "var(--success)" : "var(--text-muted)" }}>
                {draft.enabled ? "Đang bật" : "Đang tắt"}
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
              <div>
                <FieldLabel>Thị trường</FieldLabel>
                <select
                  value={draft.market}
                  disabled={!isNew}
                  onChange={(e) => patch({ market: e.target.value as CampaignMarket, items: [] })}
                  style={inputStyle}
                >
                  {CAMPAIGN_MARKETS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel>Bắt đầu</FieldLabel>
                <input type="datetime-local" value={localInput(draft.startsAt)} onChange={(e) => setStart(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <FieldLabel>Số ngày hiển thị</FieldLabel>
                <input type="number" min={1} max={366} value={days} onChange={(e) => setDays(Number(e.target.value))} style={inputStyle} />
              </div>
              <div>
                <FieldLabel>Kết thúc</FieldLabel>
                <input type="datetime-local" value={localInput(draft.endsAt)} onChange={(e) => setEnd(e.target.value)} style={inputStyle} />
              </div>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Khách thấy ưu đãi đến hết ngày {lastDay(draft.endsAt)}.
            </div>
          </Section>

          <Section title="Vị trí hiển thị" hint="Có hiệu lực với bản cập nhật app sau ngày 10/12/2026. Bản 1.0.7 trở về trước luôn hiện ở cả ba chỗ.">
            <Check checked={draft.showStorePopup} onChange={(next) => patch({ showStorePopup: next })}>
              Tab Cửa hàng — popup mỗi lần khách mở tab
            </Check>
            <Check checked={draft.showStoreTag} onChange={(next) => patch({ showStoreTag: next })}>
              Tab Cửa hàng — thẻ đỏ “{draft.priceLabel || "tên ưu đãi"}” cạnh sản phẩm, bấm vào mở popup
            </Check>
            <Check checked={draft.showRoadmap} onChange={(next) => patch({ showRoadmap: next })}>
              Tab Lộ trình — 1 lần mỗi người, từ ngày tập thứ
              <input
                type="number"
                min={1}
                max={60}
                value={draft.roadmapFromDay}
                onChange={(e) => patch({ roadmapFromDay: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })}
                style={{ ...inputStyle, width: 64, padding: "4px 8px" }}
              />
            </Check>
          </Section>

          <Section title="Nội dung popup">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <FieldLabel>Tên ưu đãi (thẻ đỏ, tên sản phẩm, đơn hàng)</FieldLabel>
                <input value={draft.priceLabel} maxLength={40} onChange={(e) => patch({ priceLabel: e.target.value })} placeholder="Quà Tết" style={inputStyle} />
              </div>
              <div>
                <FieldLabel>Dòng nhỏ trên ảnh</FieldLabel>
                <input value={draft.eyebrow} maxLength={40} onChange={(e) => patch({ eyebrow: e.target.value })} placeholder="QUÀ TẾT THERAHOME" style={inputStyle} />
              </div>
            </div>
            <div>
              <FieldLabel>Tiêu đề</FieldLabel>
              <input value={draft.title} maxLength={80} onChange={(e) => patch({ title: e.target.value })} placeholder="Tết trao yêu thương" style={inputStyle} />
            </div>
            <div>
              <FieldLabel>Mô tả</FieldLabel>
              <textarea value={draft.body} rows={2} maxLength={240} onChange={(e) => patch({ body: e.target.value })} style={{ ...inputStyle, resize: "vertical" }} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: 10, alignItems: "end" }}>
              <div>
                <FieldLabel>Dòng ghi chú dưới giá</FieldLabel>
                <input value={draft.note} maxLength={80} onChange={(e) => patch({ note: e.target.value })} style={inputStyle} />
              </div>
              <GhostBtn onClick={() => patch({ note: `Ưu đãi đến hết ngày ${lastDay(draft.endsAt)}` })}>Lấy theo ngày kết thúc</GhostBtn>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <FieldLabel>Chữ trên nút</FieldLabel>
                <input value={draft.cta} maxLength={30} onChange={(e) => patch({ cta: e.target.value })} placeholder="Đặt hàng" style={inputStyle} />
              </div>
              <div>
                <FieldLabel>Ảnh</FieldLabel>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <label style={{ ...inputStyle, width: "auto", cursor: uploading ? "default" : "pointer", display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                    <Icon name="image" size={14} />
                    {uploading ? "Đang tải…" : "Tải ảnh lên"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void uploadImage(file);
                      }}
                    />
                  </label>
                  {draft.imageUrl ? <GhostBtn onClick={() => patch({ imageUrl: null })}>Dùng ảnh mặc định</GhostBtn> : <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Đang dùng ảnh Tết có sẵn trong app</span>}
                </div>
              </div>
            </div>
          </Section>

          <Section title="Sản phẩm và giá ưu đãi" hint="Mỗi sản phẩm thành một ô trong popup. Giá ưu đãi phải thấp hơn giá niêm yết.">
            {catalog === null ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Đang tải sản phẩm…</div>
            ) : (
              <>
                {draft.items.map((item, index) => {
                  const base = catalogById.get(item.itemId);
                  return (
                    <div key={`${item.itemId}-${index}`} style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 0.9fr 0.9fr auto", gap: 8, alignItems: "end" }}>
                      <div>
                        <FieldLabel>Sản phẩm</FieldLabel>
                        <select
                          value={item.itemId}
                          onChange={(e) => updateItem(index, { itemId: e.target.value })}
                          style={inputStyle}
                        >
                          {base ? null : <option value={item.itemId}>{item.itemId || "Chọn sản phẩm"}</option>}
                          {(catalog ?? [])
                            .filter((option) => option.id === item.itemId || !draft.items.some((entry) => entry.itemId === option.id))
                            .map((option) => (
                              <option key={option.id} value={option.id}>{option.name} — {option.priceText}</option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <FieldLabel>Tên trong popup</FieldLabel>
                        <input value={item.label} placeholder={base?.name} onChange={(e) => updateItem(index, { label: e.target.value })} style={inputStyle} />
                      </div>
                      <div>
                        <FieldLabel>Giá ưu đãi</FieldLabel>
                        <input
                          type="number"
                          min={0}
                          step={draft.market === "VN" ? 1000 : 1}
                          value={item.price || ""}
                          onChange={(e) => updateItem(index, { price: Number(e.target.value) })}
                          style={{ ...inputStyle, borderColor: base?.listPrice !== null && base && item.price >= (base.listPrice ?? Infinity) ? "var(--error)" : "var(--border-input)" }}
                        />
                      </div>
                      <div>
                        <FieldLabel>Nhãn góc (tuỳ chọn)</FieldLabel>
                        <input value={item.tag} placeholder="Quà trọn bộ" maxLength={24} onChange={(e) => updateItem(index, { tag: e.target.value })} style={inputStyle} />
                      </div>
                      <button
                        type="button"
                        aria-label="Bỏ sản phẩm"
                        onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }))}
                        style={{ border: "none", background: "none", cursor: "pointer", padding: 8 }}
                      >
                        <Icon name="trash-2" size={16} color="var(--error)" />
                      </button>
                    </div>
                  );
                })}
                {priceProblems.length ? (
                  <div style={{ fontSize: 12.5, color: "var(--error)" }}>{priceProblems.join(" · ")}</div>
                ) : null}
                {draft.items.length < 6 && unusedCatalog.length ? (
                  <div>
                    <GhostBtn
                      onClick={() => {
                        const next = unusedCatalog[0];
                        setDraft((d) => ({ ...d, items: [...d.items, { itemId: next.id, price: 0, label: "", tag: "" }] }));
                      }}
                    >
                      + Thêm sản phẩm
                    </GhostBtn>
                  </div>
                ) : null}
              </>
            )}
          </Section>
        </div>

        <PopupPreview draft={draft} catalog={catalogById} selected={previewItem} onSelect={setPreviewItem} />
      </div>
    </Modal>
  );
}

// Mirrors TheraHOME-APP/src/components/store/StoreCampaignPopup.tsx closely
// enough to judge copy length and picture crop. The app's popup is a dark
// card; these rgba values match its storeColors (campaignChip / campaignScrim),
// which have no token on the web.
const previewCard: CSSProperties = {
  background: "rgba(12,19,26,0.96)",
  borderRadius: 24,
  overflow: "hidden",
  color: "var(--text-on-primary)",
  boxShadow: "var(--shadow-card)",
};

function PopupPreview({
  draft,
  catalog,
  selected,
  onSelect,
}: {
  draft: StoreCampaignAdmin;
  catalog: Map<string, CampaignCatalogItem>;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const picked = Math.min(selected, Math.max(0, draft.items.length - 1));
  return (
    <div style={{ position: "sticky", top: 0, display: "flex", flexDirection: "column", gap: 8 }}>
      <FieldLabel>Xem trước trong app</FieldLabel>
      <div style={{ background: "rgba(4,8,12,0.74)", borderRadius: 20, padding: 14 }}>
        <div style={previewCard}>
          <div style={{ position: "relative", height: 190 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={draft.imageUrl || DEFAULT_IMAGE} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(12,19,26,0) 45%, rgba(12,19,26,0.96) 100%)" }} />
            {draft.eyebrow ? (
              <div style={{ position: "absolute", top: 12, left: 12, padding: "5px 10px", borderRadius: 999, background: "rgba(12,19,26,0.58)", color: "var(--accent-yellow)", fontSize: 10.5, fontWeight: 800, letterSpacing: 1.2 }}>
                {draft.eyebrow}
              </div>
            ) : null}
            <div style={{ position: "absolute", top: 10, right: 10, width: 28, height: 28, borderRadius: 999, background: "rgba(12,19,26,0.58)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="x" size={14} color="var(--text-on-primary)" />
            </div>
          </div>
          <div style={{ padding: "0 16px 16px", marginTop: -28, position: "relative" }}>
            <div style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.2 }}>{draft.title || "Tiêu đề popup"}</div>
            {draft.body ? <div style={{ fontSize: 12.5, opacity: 0.75, marginTop: 6, lineHeight: 1.45 }}>{draft.body}</div> : null}
            <div style={{ display: "grid", gridTemplateColumns: draft.items.length > 1 ? "1fr 1fr" : "1fr", gap: 8, marginTop: 14 }}>
              {draft.items.map((item, index) => {
                const base = catalog.get(item.itemId);
                const active = index === picked;
                return (
                  <button
                    type="button"
                    key={`${item.itemId}-${index}`}
                    onClick={() => onSelect(index)}
                    style={{
                      position: "relative",
                      textAlign: "left",
                      padding: "14px 10px 10px",
                      borderRadius: 14,
                      border: active ? "2px solid var(--color-primary)" : "2px solid transparent",
                      background: "rgba(255,255,255,0.07)",
                      color: "var(--text-on-primary)",
                      cursor: "pointer",
                      fontFamily: "var(--font-family)",
                    }}
                  >
                    {item.tag ? (
                      <span style={{ position: "absolute", top: -9, left: 10, padding: "2px 8px", borderRadius: 999, background: "var(--error)", fontSize: 10, fontWeight: 700 }}>{item.tag}</span>
                    ) : null}
                    <div style={{ fontSize: 11.5, opacity: 0.8 }}>{item.label || base?.name || "Sản phẩm"}</div>
                    <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>{item.price > 0 ? formatCampaignPrice(item.price, draft.market) : "—"}</div>
                    {base?.priceText ? <div style={{ fontSize: 11, opacity: 0.5, textDecoration: "line-through" }}>{base.priceText}</div> : null}
                  </button>
                );
              })}
            </div>
            {draft.note ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 11.5, opacity: 0.8, marginTop: 12 }}>
                <Icon name="sparkles" size={12} color="var(--accent-yellow)" />
                {draft.note}
              </div>
            ) : null}
            <div style={{ marginTop: 12, padding: "11px 0", borderRadius: 999, background: "var(--color-primary)", textAlign: "center", fontWeight: 700, fontSize: 14 }}>
              {draft.cta || "Đặt hàng"}
            </div>
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
        Bản xem trước gần đúng; chữ quá dài sẽ xuống dòng giống trong app. Bấm vào ô sản phẩm để xem ô được chọn.
      </div>
    </div>
  );
}
