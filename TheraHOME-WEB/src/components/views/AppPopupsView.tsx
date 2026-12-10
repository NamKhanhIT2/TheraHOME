"use client";

// "Popup mở app" — the popup a customer is greeted with when they open the
// app (owner, 2026-12-10: "tham khảo 1 số mobile app thỉnh thoảng khi người
// dùng vào app là cứ thấy banner/popup ... cho vào tab popup đang có luôn").
// Data layer: src/lib/appPopups.ts. The app side, and the rules for who
// sees what: TheraHOME-APP/src/lib/appPopups.ts + src/components/AppPopup.tsx.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Badge, FieldLabel, GhostBtn, inputStyle, PrimaryBtn, SectionCard } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { pushToast } from "@/components/ui/Toast";
import { uploadAppPopupImage } from "@/lib/db";
import {
  deleteAppPopup,
  fetchAppPopupsAdmin,
  POPUP_AUDIENCES,
  POPUP_FREQUENCIES,
  POPUP_MARKETS,
  POPUP_SCREENS,
  popupErrorMessage,
  popupStatus,
  saveAppPopup,
  setAppPopupEnabled,
  type AppPopupAdmin,
  type PopupLayout,
  type PopupLinkKind,
} from "@/lib/appPopups";
import {
  clamp,
  daysBetween,
  formatDay,
  formatStamp,
  fromLocalInput,
  lastDay,
  localInput,
  Section,
  startOfToday,
  STATUS_META,
  Switch,
} from "@/components/views/StoreCampaignsView";

const DAY = 24 * 60 * 60 * 1000;

function blankPopup(): AppPopupAdmin {
  const start = startOfToday();
  return {
    id: crypto.randomUUID(),
    name: "",
    enabled: false,
    market: "VN",
    audience: "all",
    layout: "image",
    imageUrl: null,
    imageAspect: null,
    title: "",
    body: "",
    ctaLabel: "Xem ngay",
    linkKind: "screen",
    linkTarget: "store",
    frequency: "daily",
    priority: 0,
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + 7 * DAY).toISOString(),
    updatedAt: null,
    stats: { viewers: 0, views: 0, clickers: 0, clicks: 0 },
  };
}

/** A new, switched-off copy starting today and running as long as `p` did. */
function duplicateOf(p: AppPopupAdmin): AppPopupAdmin {
  const start = startOfToday();
  return {
    ...p,
    id: crypto.randomUUID(),
    name: `${p.name} (bản sao)`.slice(0, 80),
    enabled: false,
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + daysBetween(p.startsAt, p.endsAt) * DAY).toISOString(),
    updatedAt: null,
    stats: { viewers: 0, views: 0, clickers: 0, clicks: 0 },
  };
}

function label<T extends string>(options: Array<[T, string, ...string[]]>, value: T): string {
  return options.find(([key]) => key === value)?.[1] ?? value;
}

function linkSummary(p: Pick<AppPopupAdmin, "linkKind" | "linkTarget">): string {
  if (p.linkKind === "screen") return `Mở ${label(POPUP_SCREENS, p.linkTarget).replace(/^Tab /, "tab ")}`;
  if (p.linkKind === "url") return `Mở link ${p.linkTarget}`;
  return "Không mở gì (chỉ thông báo)";
}

function statsLine(p: AppPopupAdmin): string {
  const { viewers, views, clickers } = p.stats;
  if (viewers === 0) return "Chưa khách nào thấy";
  const rate = Math.round((clickers / viewers) * 1000) / 10;
  return `${viewers} khách đã thấy (${views} lượt hiện) · ${clickers} khách bấm · tỉ lệ bấm ${rate}%`;
}

export function AppPopupsView() {
  const [popups, setPopups] = useState<AppPopupAdmin[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ draft: AppPopupAdmin; isNew: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Statuses ("Đang hiển thị", "Sắp chạy"…) are read against the moment the
  // list was loaded, not a clock that moves while rendering.
  const [now, setNow] = useState(0);

  function reload() {
    fetchAppPopupsAdmin()
      .then((rows) => {
        setNow(Date.now());
        setPopups(rows);
        setLoadError(null);
      })
      .catch((error) => setLoadError(popupErrorMessage(error)));
  }
  useEffect(reload, []);

  async function toggle(p: AppPopupAdmin, enabled: boolean) {
    const inWindow = now >= new Date(p.startsAt).getTime() && now < new Date(p.endsAt).getTime();
    const question = enabled
      ? inWindow
        ? `Bật "${p.name}"? Popup đang trong thời gian chạy, khách mở app sẽ thấy ngay.`
        : `Bật "${p.name}"? Khách chỉ thấy từ ${formatDay(p.startsAt)} đến hết ${lastDay(p.endsAt)}.`
      : `Tắt "${p.name}"? Khách sẽ không thấy popup này nữa.`;
    if (!window.confirm(question)) return;
    setBusy(p.id);
    try {
      const saved = await setAppPopupEnabled(p, enabled);
      setPopups((rows) => (rows ?? []).map((row) => (row.id === saved.id ? saved : row)));
      pushToast(enabled ? "Đã bật popup" : "Đã tắt popup");
    } catch (error) {
      pushToast(popupErrorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function remove(p: AppPopupAdmin) {
    if (!window.confirm(`Xoá hẳn "${p.name}"? Số liệu xem/bấm của popup này cũng mất. Muốn giữ số liệu thì chỉ cần tắt.`)) return;
    setBusy(p.id);
    try {
      await deleteAppPopup(p.id);
      setPopups((rows) => (rows ?? []).filter((row) => row.id !== p.id));
      pushToast("Đã xoá popup");
    } catch (error) {
      pushToast(popupErrorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <SectionCard
        title="Popup khi mở app"
        action={<PrimaryBtn icon="plus" onClick={() => setEditing({ draft: blankPopup(), isNew: true })}>Tạo popup</PrimaryBtn>}
      >
        <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 16 }}>
          Popup quảng cáo hiện lên khi khách mở app, ở Trang chủ: một tấm ảnh (bấm vào ảnh để mở) hoặc một thẻ có tiêu đề, nội dung
          và nút. Mỗi lần mở app khách chỉ thấy <b>tối đa 1 popup</b>; nhiều popup cùng chạy thì popup có độ ưu tiên cao hơn hiện
          trước. Không hiện chồng lên popup nhắc giờ tập hay popup “Mời bạn bè”. Sửa ở đây là app nhận ở lần mở tiếp theo. Chỉ
          các bản app có tính năng này (bản cập nhật sau ngày 10/12/2026) mới hiện popup.
        </div>

        {loadError ? (
          <div style={{ padding: 14, borderRadius: 12, background: "var(--error-tint)", color: "var(--error)", fontSize: 13 }}>{loadError}</div>
        ) : popups === null ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Đang tải…</div>
        ) : popups.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có popup nào.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {popups.map((p) => {
              const [statusLabel, color, bg] = STATUS_META[popupStatus(p, now)];
              return (
                <div
                  key={p.id}
                  style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, padding: 12, borderRadius: 14, border: "1px solid var(--border-light)", background: "var(--bg-card)" }}
                >
                  {p.imageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={p.imageUrl} alt="" style={{ width: 60, height: 74, objectFit: "cover", borderRadius: 10, flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 60, height: 74, borderRadius: 10, background: "var(--bg-card-alt)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Icon name="megaphone" size={20} color="var(--text-muted)" />
                    </div>
                  )}
                  <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700, fontSize: 14.5, color: "var(--text-primary)" }}>{p.name}</span>
                      <Badge color={color} bg={bg}>{statusLabel}</Badge>
                      <Badge color="var(--text-secondary)" bg="var(--bg-card-alt)">{p.layout === "image" ? "Ảnh" : "Thẻ"}</Badge>
                      {p.priority !== 0 ? <Badge color="var(--color-primary)" bg="var(--color-primary-tint-10)">Ưu tiên {p.priority}</Badge> : null}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>
                      {label(POPUP_MARKETS, p.market)} · {label(POPUP_AUDIENCES, p.audience)} · {label(POPUP_FREQUENCIES, p.frequency)}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                      {formatDay(p.startsAt)} → {lastDay(p.endsAt)} ({daysBetween(p.startsAt, p.endsAt)} ngày) · {linkSummary(p)}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2, fontWeight: 600 }}>{statsLine(p)}</div>
                    {p.updatedAt ? (
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>Sửa lần cuối: {formatStamp(p.updatedAt)}</div>
                    ) : null}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: "auto" }}>
                    <Switch on={p.enabled} disabled={busy === p.id} label={p.enabled ? "Tắt popup" : "Bật popup"} onChange={(next) => toggle(p, next)} />
                    <GhostBtn onClick={() => setEditing({ draft: duplicateOf(p), isNew: true })}>Nhân bản</GhostBtn>
                    <GhostBtn onClick={() => setEditing({ draft: { ...p }, isNew: false })}>Sửa</GhostBtn>
                    <button
                      type="button"
                      aria-label="Xoá popup"
                      title="Xoá popup"
                      disabled={busy === p.id}
                      onClick={() => void remove(p)}
                      style={{ border: "none", background: "none", cursor: "pointer", padding: 6 }}
                    >
                      <Icon name="trash-2" size={16} color="var(--error)" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {editing ? (
        <PopupEditor
          initial={editing.draft}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setPopups((rows) => {
              const list = rows ?? [];
              const exists = list.some((row) => row.id === saved.id);
              const next = exists ? list.map((row) => (row.id === saved.id ? saved : row)) : [saved, ...list];
              return next.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
            });
            setNow(Date.now());
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Choice({ checked, onSelect, title, hint }: { checked: boolean; onSelect: () => void; title: ReactNode; hint?: ReactNode }) {
  return (
    <label
      style={{
        display: "flex",
        gap: 10,
        alignItems: "flex-start",
        padding: "10px 12px",
        borderRadius: 12,
        border: `1.5px solid ${checked ? "var(--color-primary)" : "var(--border-input)"}`,
        background: checked ? "var(--color-primary-tint-10)" : "var(--bg-card)",
        cursor: "pointer",
        flex: 1,
        minWidth: 0,
      }}
    >
      <input type="radio" checked={checked} onChange={onSelect} style={{ marginTop: 2, accentColor: "var(--color-primary)" }} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>{title}</span>
        {hint ? <span style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.45 }}>{hint}</span> : null}
      </span>
    </label>
  );
}

function PopupEditor({
  initial,
  isNew,
  onClose,
  onSaved,
}: {
  initial: AppPopupAdmin;
  isNew: boolean;
  onClose: () => void;
  onSaved: (saved: AppPopupAdmin) => void;
}) {
  const [draft, setDraft] = useState<AppPopupAdmin>(initial);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  function patch(next: Partial<AppPopupAdmin>) {
    setDraft((d) => ({ ...d, ...next }));
  }

  const days = daysBetween(draft.startsAt, draft.endsAt);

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

  function setLinkKind(kind: PopupLinkKind) {
    patch({ linkKind: kind, linkTarget: kind === "screen" ? "store" : kind === "url" ? "https://" : "" });
  }

  async function uploadImage(file: File) {
    setUploading(true);
    try {
      const { url, aspect } = await uploadAppPopupImage(draft.id, file);
      patch({ imageUrl: url, imageAspect: aspect });
    } catch (error) {
      pushToast(popupErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  const problem = useMemo(() => {
    if (!draft.name.trim()) return "Hãy đặt tên cho popup";
    if (new Date(draft.endsAt).getTime() <= new Date(draft.startsAt).getTime()) return "Ngày kết thúc phải sau ngày bắt đầu";
    if (draft.layout === "image" && !draft.imageUrl) return "Popup dạng ảnh cần tải ảnh lên";
    if (draft.layout === "card" && !draft.title.trim()) return "Popup dạng thẻ cần tiêu đề";
    if (draft.layout === "card" && draft.linkKind !== "none" && !draft.ctaLabel.trim()) return "Hãy nhập chữ trên nút";
    if (draft.linkKind === "url" && !/^https:\/\/\S+\.\S+$/.test(draft.linkTarget.trim())) return "Link phải bắt đầu bằng https://";
    return null;
  }, [draft]);

  async function save() {
    if (saving) return;
    if (problem) {
      pushToast(problem);
      return;
    }
    setSaving(true);
    try {
      const saved = await saveAppPopup({ ...draft, linkTarget: draft.linkTarget.trim() });
      pushToast(isNew ? "Đã tạo popup" : "Đã lưu — app nhận nội dung mới ở lần mở tiếp theo");
      onSaved(saved);
    } catch (error) {
      pushToast(popupErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isNew ? "Tạo popup khi mở app" : "Sửa popup khi mở app"}
      onClose={onClose}
      width={1040}
      footer={
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, width: "100%" }}>
          <div style={{ fontSize: 12, color: problem ? "var(--warning)" : "var(--text-muted)" }}>{problem ?? "Sẵn sàng lưu"}</div>
          <div style={{ display: "flex", gap: 10 }}>
            <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
            <PrimaryBtn onClick={save} disabled={saving || uploading}>{saving ? "Đang lưu…" : "Lưu"}</PrimaryBtn>
          </div>
        </div>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 375px", gap: 24, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Section title="Tên, bật / tắt và thời gian" hint="Tên chỉ để quản lý, khách không thấy. Tắt là app không hiện popup này nữa từ lần mở tiếp theo.">
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 12, alignItems: "end" }}>
              <div>
                <FieldLabel>Tên popup</FieldLabel>
                <input value={draft.name} maxLength={80} onChange={(e) => patch({ name: e.target.value })} placeholder="Sale 12.12 TheraNECK+" style={inputStyle} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, paddingBottom: 8 }}>
                <Switch on={draft.enabled} onChange={(next) => patch({ enabled: next })} label="Bật popup" />
                <span style={{ fontSize: 13.5, fontWeight: 600, color: draft.enabled ? "var(--success)" : "var(--text-muted)" }}>
                  {draft.enabled ? "Đang bật" : "Đang tắt"}
                </span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 80px minmax(0, 1fr)", gap: 10 }}>
              <div>
                <FieldLabel>Bắt đầu</FieldLabel>
                <input type="datetime-local" value={localInput(draft.startsAt)} onChange={(e) => setStart(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <FieldLabel>Số ngày</FieldLabel>
                <input type="number" min={1} max={366} value={days} onChange={(e) => setDays(Number(e.target.value))} style={inputStyle} />
              </div>
              <div>
                <FieldLabel>Kết thúc</FieldLabel>
                <input type="datetime-local" value={localInput(draft.endsAt)} onChange={(e) => setEnd(e.target.value)} style={inputStyle} />
              </div>
            </div>
          </Section>

          <Section title="Ai sẽ thấy">
            <div style={{ display: "grid", gridTemplateColumns: "180px minmax(0, 1fr)", gap: 10 }}>
              <div>
                <FieldLabel>Thị trường</FieldLabel>
                <select value={draft.market} onChange={(e) => patch({ market: e.target.value as AppPopupAdmin["market"] })} style={inputStyle}>
                  {POPUP_MARKETS.map(([value, text]) => (
                    <option key={value} value={value}>{text}</option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel>Đối tượng</FieldLabel>
                <select value={draft.audience} onChange={(e) => patch({ audience: e.target.value as AppPopupAdmin["audience"] })} style={inputStyle}>
                  {POPUP_AUDIENCES.map(([value, text]) => (
                    <option key={value} value={value}>{text}</option>
                  ))}
                </select>
              </div>
            </div>
            {draft.market === "ALL" ? (
              <div style={{ fontSize: 12, color: "var(--warning)" }}>Mọi thị trường thấy cùng một nội dung — chữ trên popup sẽ không được dịch.</div>
            ) : null}
          </Section>

          <Section title="Bao lâu hiện lại" hint="Mỗi lần mở app khách chỉ thấy tối đa 1 popup. Nhiều popup cùng đến lượt thì số ưu tiên lớn hơn hiện trước, bằng nhau thì popup bắt đầu sau hiện trước.">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {POPUP_FREQUENCIES.map(([value, title, hint]) => (
                <Choice key={value} checked={draft.frequency === value} onSelect={() => patch({ frequency: value })} title={title} hint={hint} />
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <FieldLabel>Độ ưu tiên</FieldLabel>
              <input
                type="number"
                min={-100}
                max={100}
                value={draft.priority}
                onChange={(e) => patch({ priority: Math.max(-100, Math.min(100, Math.round(Number(e.target.value) || 0))) })}
                style={{ ...inputStyle, width: 90 }}
              />
            </div>
          </Section>

          <Section title="Kiểu popup và nội dung">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Choice
                checked={draft.layout === "image"}
                onSelect={() => patch({ layout: "image" as PopupLayout })}
                title="Chỉ ảnh (poster)"
                hint="Một tấm ảnh dọc, bấm vào ảnh là mở. Kiểu Shopee, Lazada. Nên dùng ảnh 4:5 (1080×1350) và viết chữ ngay trên ảnh."
              />
              <Choice
                checked={draft.layout === "card"}
                onSelect={() => patch({ layout: "card" as PopupLayout })}
                title="Thẻ: ảnh + chữ + nút"
                hint="Ảnh ngang (không bắt buộc), tiêu đề, nội dung và một nút bấm. Chữ sửa được không cần làm lại ảnh."
              />
            </div>

            <div>
              <FieldLabel>{draft.layout === "image" ? "Ảnh (bắt buộc)" : "Ảnh (không bắt buộc, nên dùng ảnh ngang 16:9)"}</FieldLabel>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label style={{ ...inputStyle, width: "auto", cursor: uploading ? "default" : "pointer", display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                  <Icon name="image" size={14} />
                  {uploading ? "Đang tải…" : draft.imageUrl ? "Đổi ảnh" : "Tải ảnh lên"}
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
                {draft.imageUrl ? <GhostBtn onClick={() => patch({ imageUrl: null, imageAspect: null })}>Bỏ ảnh</GhostBtn> : null}
                {draft.imageUrl && draft.imageAspect ? (
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Tỉ lệ ảnh {draft.imageAspect.toFixed(2)} (rộng / cao)</span>
                ) : null}
              </div>
            </div>

            {draft.layout === "card" ? (
              <>
                <div>
                  <FieldLabel>Tiêu đề (tối đa 2 dòng trong app)</FieldLabel>
                  <input value={draft.title} maxLength={80} onChange={(e) => patch({ title: e.target.value })} placeholder="Ưu đãi 12.12 — giảm 30%" style={inputStyle} />
                </div>
                <div>
                  <FieldLabel>Nội dung (tối đa 5 dòng trong app)</FieldLabel>
                  <textarea value={draft.body} rows={3} maxLength={300} onChange={(e) => patch({ body: e.target.value })} style={{ ...inputStyle, resize: "vertical" }} />
                </div>
                <div style={{ maxWidth: 280 }}>
                  <FieldLabel>Chữ trên nút</FieldLabel>
                  <input
                    value={draft.ctaLabel}
                    maxLength={30}
                    onChange={(e) => patch({ ctaLabel: e.target.value })}
                    placeholder={draft.linkKind === "none" ? "Đã hiểu" : "Xem ngay"}
                    style={inputStyle}
                  />
                </div>
              </>
            ) : (
              <div>
                <FieldLabel>Mô tả ảnh cho trình đọc màn hình (không bắt buộc)</FieldLabel>
                <input value={draft.title} maxLength={80} onChange={(e) => patch({ title: e.target.value })} placeholder="Sale 12.12 giảm 30% máy TheraNECK+" style={inputStyle} />
              </div>
            )}
          </Section>

          <Section title="Khi khách bấm" hint={draft.layout === "image" ? "Bấm vào ảnh." : "Bấm nút trên thẻ."}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Choice checked={draft.linkKind === "screen"} onSelect={() => setLinkKind("screen")} title="Mở một màn trong app" />
              <Choice checked={draft.linkKind === "url"} onSelect={() => setLinkKind("url")} title="Mở link web" hint="Mở trong trình duyệt ngay trong app" />
              <Choice checked={draft.linkKind === "none"} onSelect={() => setLinkKind("none")} title="Không mở gì" hint="Chỉ là thông báo" />
            </div>
            {draft.linkKind === "screen" ? (
              <select value={draft.linkTarget} onChange={(e) => patch({ linkTarget: e.target.value })} style={{ ...inputStyle, maxWidth: 320 }}>
                {POPUP_SCREENS.map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            ) : draft.linkKind === "url" ? (
              <input value={draft.linkTarget} maxLength={500} onChange={(e) => patch({ linkTarget: e.target.value })} placeholder="https://therahomeai.com/..." style={inputStyle} />
            ) : null}
          </Section>
        </div>

        <PopupPreview draft={draft} />
      </div>
    </Modal>
  );
}

// A copy of TheraHOME-APP/src/components/AppPopup.tsx on a 375×812 iPhone:
// poster = min(375 − 56, 360) wide at the picture's ratio, at most 62% of
// the screen tall; card = min(375 − 40, 380) = 335 wide, photo at most 30%
// of the screen tall; the same type sizes and line limits. Colours are the
// app's own (tokens --campaign-*), shared with the gift popup.
const PHONE_W = 375;
const PHONE_H = 812;

function PopupPreview({ draft }: { draft: AppPopupAdmin }) {
  const aspect = draft.imageAspect ?? 0.8;
  const canMute = draft.frequency !== "once";
  const mute = canMute ? (
    <div style={{ marginTop: 12, fontSize: 13, fontWeight: 600, color: "var(--campaign-panel-muted)", textAlign: "center" }}>Không hiện lại</div>
  ) : null;

  let body: ReactNode;
  if (draft.layout === "image") {
    let width = Math.min(PHONE_W - 56, 360);
    let height = width / aspect;
    if (height > PHONE_H * 0.62) {
      height = PHONE_H * 0.62;
      width = height * aspect;
    }
    body = (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        {draft.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={draft.imageUrl} alt="" style={{ width, height, objectFit: "cover", borderRadius: 20, display: "block" }} />
        ) : (
          <div style={{ width, height, borderRadius: 20, border: "2px dashed var(--campaign-panel-faint)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--campaign-panel-muted)", fontSize: 13 }}>
            Chưa có ảnh
          </div>
        )}
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            marginTop: 18,
            border: "1.5px solid var(--campaign-panel-muted)",
            background: "var(--campaign-chip)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="x" size={20} color="var(--campaign-panel-text)" />
        </div>
        {mute}
      </div>
    );
  } else {
    const width = Math.min(PHONE_W - 40, 380);
    const photo = draft.imageUrl ? Math.round(Math.min(width / aspect, PHONE_H * 0.3)) : 0;
    body = (
      <div style={{ width, borderRadius: 28, overflow: "hidden", background: "var(--campaign-panel)", color: "var(--campaign-panel-text)", position: "relative" }}>
        {draft.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={draft.imageUrl} alt="" style={{ width, height: photo, objectFit: "cover", display: "block" }} />
        ) : null}
        <div style={{ position: "absolute", top: 12, right: 12, width: 36, height: 36, borderRadius: 18, background: "var(--campaign-chip)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name="x" size={18} color="var(--campaign-panel-text)" />
        </div>
        <div style={{ padding: draft.imageUrl ? "18px 20px 18px" : "24px 20px 18px" }}>
          <div style={{ fontSize: 22, lineHeight: "28px", fontWeight: 700, marginRight: draft.imageUrl ? 0 : 36, ...clamp(2) }}>{draft.title || "Tiêu đề popup"}</div>
          {draft.body ? (
            <div style={{ fontSize: 15, lineHeight: "21px", marginTop: 8, color: "var(--campaign-panel-muted)", whiteSpace: "pre-line", ...clamp(5) }}>{draft.body}</div>
          ) : null}
          <div
            style={{
              marginTop: 18,
              height: 50,
              borderRadius: 25,
              background: "var(--campaign-panel-action)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "0 16px",
              fontWeight: 700,
              fontSize: 16,
            }}
          >
            <span style={{ minWidth: 0, ...clamp(1) }}>{draft.ctaLabel || "Đã hiểu"}</span>
          </div>
          {mute}
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: "sticky", top: 0, display: "flex", flexDirection: "column", gap: 8 }}>
      <FieldLabel>Xem trước trong app (iPhone 375pt)</FieldLabel>
      <div
        style={{
          background: "var(--campaign-scrim)",
          borderRadius: 24,
          minHeight: 640,
          padding: "24px 0",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-family)",
        }}
      >
        {body}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
        Cùng kích thước, cỡ chữ và giới hạn dòng như app. Ảnh dọc giữ nguyên tỉ lệ, cao tối đa khoảng 2/3 màn hình. Tiêu đề tối đa 2
        dòng, nội dung 5 dòng; chữ bị cắt “…” ở đây thì trong app cũng bị cắt.
      </div>
    </div>
  );
}
