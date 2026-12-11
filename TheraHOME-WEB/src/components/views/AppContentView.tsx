"use client";

// Real data: app_config. These are values the mobile app used to hardcode in
// its bundle — changing the support hotline or the Home "Hướng dẫn nhanh"
// video meant a code change plus a store release. Saving here takes effect on
// every install within a few minutes (mobile caches for 5 minutes; see
// TheraHOME-APP/src/hooks/useAppConfig.ts), no new build required.
import { useEffect, useState, type CSSProperties } from "react";
import { SectionCard, PrimaryBtn, FieldLabel, inputStyle, MissingTranslationNote, countMissing } from "@/components/ui/primitives";
import { pushToast } from "@/components/ui/Toast";
import { fetchAppConfig, saveAppConfig, type AppConfigRow } from "@/lib/db";

/** Human labels + help text per key. A key present in the DB but missing
 * here still renders (raw key as the label), so adding a row server-side
 * never leaves it uneditable. */
const FIELD_META: Record<string, { label: string; help: string; localized: boolean; placeholder?: string; multiline?: boolean }> = {
  support_hotline: {
    label: "Số hotline (để trống = ẨN mục hotline trong app)",
    help:
      "Hiện đang để trống nên app KHÔNG hiển thị mục Hotline (Hồ sơ → Trợ giúp) — người dùng vẫn liên hệ qua Chat chuyên gia, Trợ lý AI và email. " +
      "Khi có tổng đài, điền số ở đây (chỉ chữ số, ví dụ 02412345678) là mục hotline xuất hiện lại ngay, không cần bản build mới.",
    localized: false,
    placeholder: "Để trống nếu chưa có hotline",
  },
  support_hotline_label: {
    label: "Hotline hiển thị + giờ làm việc",
    help: "Dòng chữ dưới mục Hotline. Chỉ có tác dụng khi đã điền số hotline ở trên.",
    localized: true,
    placeholder: "Ví dụ: 024 1234 5678 · 8:00–21:00",
  },
  support_email: {
    label: "Email hỗ trợ",
    help: "Hiện ở Hồ sơ → Trợ giúp; bấm vào sẽ mở ứng dụng email.",
    localized: false,
    placeholder: "support@therahomeai.com",
  },
  motion_tracking_enabled: {
    label: 'Tính năng "Tập cùng chuyên viên" (gõ off để TẮT trên mọi máy)',
    help:
      "Màn hình bật camera chấm động tác theo thời gian thực. Để trống hoặc bất kỳ giá trị nào khác ngoài off là ĐANG BẬT. " +
      "Gõ off rồi Lưu là tính năng biến mất khỏi mọi điện thoại trong khoảng 5 phút, không cần bản build mới — " +
      "đây là van an toàn nếu có máy nào chấm sai. Tắt tính năng KHÔNG xoá bài mẫu đã đăng; bật lại là có ngay.",
    localized: false,
    placeholder: "on",
  },
  upgrade_card_title: {
    label: 'Thẻ "Nâng cấp" trên Trang chủ — tiêu đề',
    help:
      "Thẻ mời nâng cấp gói, nằm trên Trang chủ dưới mục Lộ trình. Thẻ tự ẩn với người đã có gói trả phí. " +
      "Để trống thì thẻ dùng tên của gói đang được đánh dấu nổi bật trong tab Gói đăng ký.",
    localized: true,
    placeholder: "Ví dụ: Nâng cấp để tập đúng hơn",
  },
  upgrade_card_body: {
    label: 'Thẻ "Nâng cấp" trên Trang chủ — nội dung',
    help: "Hai đến ba dòng. Để trống thì thẻ dùng mô tả ngắn của gói nổi bật.",
    localized: true,
    multiline: true,
    placeholder: "Mở khoá chấm dáng tập qua video, chat AI không giới hạn...",
  },
  referral_popup_enabled: {
    label: 'Popup giới thiệu "Mời bạn bè" (gõ off để TẮT)',
    help:
      "Popup hiện MỘT LẦN cho mỗi máy, lần đầu khách mở app sau khi cài được 1 ngày (khách cũ: lần đầu mở bản mới), rồi không hiện lại nữa. " +
      "Để trống hoặc bất kỳ giá trị nào khác ngoài off là đang bật.",
    localized: false,
    placeholder: "on",
  },
  referral_popup_title: {
    label: 'Popup "Mời bạn bè" — tiêu đề',
    help: "Dòng chữ lớn trên cùng. Để trống thì app dùng câu mặc định.",
    localized: true,
    placeholder: "Mời bạn bè, nhận quà từ TheraHOME",
  },
  referral_popup_body: {
    label: 'Popup "Mời bạn bè" — nội dung',
    help:
      "Hai đến ba câu giới thiệu chương trình. Nếu đổi mức voucher trong cấu hình referral_join_* / referral_order_*, nhớ sửa số tiền ở đây cho khớp.",
    localized: true,
    multiline: true,
    placeholder: "Gửi link mời của bạn cho người thân, bạn bè...",
  },
  referral_popup_cta: {
    label: 'Popup "Mời bạn bè" — chữ trên nút',
    help: "Nút mở màn Hồ sơ → Mời bạn bè.",
    localized: true,
    placeholder: "Xem link mời của tôi",
  },
  ios_min_version: {
    label: "iOS — phiên bản tối thiểu (ĐỂ TRỐNG = tắt). Chặn app cũ hơn",
    help:
      "Ai đang dùng bản THẤP HƠN số này sẽ thấy màn 'Cần cập nhật ứng dụng' KHÔNG BẤM BỎ QUA ĐƯỢC, chỉ còn nút mở App Store. " +
      "Dùng khi bản cũ thật sự hỏng — ví dụ server đã đổi và bản cũ gọi sai. Ghi dạng 1.0.2, đúng số hiện trên App Store. " +
      "CẢNH BÁO: đừng điền số của bản ĐANG CHỜ APPLE DUYỆT — người của Apple cài bản cũ hơn sẽ bị chặn và từ chối app. " +
      "Chỉ nâng sau khi bản mới đã lên store. Để trống là không chặn ai.",
    localized: false,
    placeholder: "Để trống nếu chưa cần chặn",
  },
  ios_latest_version: {
    label: "iOS — phiên bản mới nhất (ĐỂ TRỐNG = tắt). Chỉ nhắc nhẹ",
    help:
      "Ai đang dùng bản thấp hơn số này sẽ thấy thẻ 'Đã có bản mới' có nút 'Để sau'. Hỏi MỘT LẦN cho mỗi bản — " +
      "bấm Để sau thì thôi, tới bản sau mới hỏi lại. Đây là cái nên dùng hằng ngày; cái ở trên chỉ dùng khi buộc phải chặn.",
    localized: false,
    placeholder: "Ví dụ: 1.0.3",
  },
  android_min_version: {
    label: "Android — phiên bản tối thiểu (ĐỂ TRỐNG = tắt). Chặn app cũ hơn",
    help:
      "Giống ô iOS phía trên, nhưng cho Android. Tách riêng vì hai store phát hành theo nhịp khác nhau: " +
      "Apple duyệt trong khoảng một ngày, Play rải bản mới ra nhiều ngày. Nâng chung một lúc là chặn nhầm người Android chưa được mời cập nhật.",
    localized: false,
    placeholder: "Để trống nếu chưa cần chặn",
  },
  android_latest_version: {
    label: "Android — phiên bản mới nhất (ĐỂ TRỐNG = tắt). Chỉ nhắc nhẹ",
    help: "Giống ô iOS, nhưng cho Android. Chờ Play rải xong rồi hãy điền, không thì nhắc người chưa tải được.",
    localized: false,
    placeholder: "Ví dụ: 1.0.3",
  },
  seasonal_theme: {
    label: "Giao diện Noel (gõ noel để BẬT, để trống để TẮT)",
    help:
      "Tuyết rơi, dây đèn, mascot đội mũ Noel trên Trang chủ, Lộ trình, Cửa hàng. Để trống hoặc gõ bất kỳ chữ nào khác là app dùng giao diện thường. " +
      "Lưu xong, app đổi trong khoảng 5 phút, không cần bản build mới. Chỉ máy đang dùng bản 1.0.6 trở lên và đã nhận bản cập nhật có giao diện Noel mới thấy.",
    localized: false,
    placeholder: "Để trống = tắt",
  },
  seasonal_theme_from: {
    label: "Giao diện Noel — bắt đầu từ ngày (để trống = ngay khi bật)",
    help: "Ghi dạng năm-tháng-ngày, ví dụ 2026-12-20. Tính theo giờ Việt Nam. Ghi sai định dạng thì app coi như đang tắt.",
    localized: false,
    placeholder: "2026-12-20",
  },
  seasonal_theme_until: {
    label: "Giao diện Noel — ngày cuối cùng (để trống = đến khi tắt tay)",
    help: "Qua hết ngày này (giờ Việt Nam) app tự về giao diện thường, không cần vào đây tắt. Ví dụ 2027-01-02.",
    localized: false,
    placeholder: "2027-01-02",
  },
  home_intro_video_url: {
    label: 'Link video nút "Hướng dẫn nhanh" (Trang chủ)',
    help: "Nút nằm cạnh 'Bắt đầu hôm nay' trên Trang chủ. Có thể đặt link riêng cho từng thị trường.",
    localized: true,
    placeholder: "https://www.youtube.com/watch?v=...",
  },
};

// Managed in a dedicated editor elsewhere, so hidden from this generic list:
// the survey "Gợi ý từ TheraHOME" title/body live in the Lộ trình → "Quản lý
// Khảo sát & Upsell" modal (PhaseContentModal's "Gợi ý sau khảo sát" tab).
const MANAGED_ELSEWHERE = new Set(["survey_suggestion_title", "survey_suggestion_body"]);

export function AppContentView() {
  const [rows, setRows] = useState<AppConfigRow[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchAppConfig()
      .then((rows) => setRows(rows.filter((r) => !MANAGED_ELSEWHERE.has(r.key))))
      .catch(() => pushToast("Không thể tải nội dung ứng dụng"));
  }, []);

  function update(key: string, patch: Partial<AppConfigRow>) {
    setRows((current) => (current ? current.map((r) => (r.key === key ? { ...r, ...patch } : r)) : current));
  }

  async function save() {
    if (!rows || saving) return;
    setSaving(true);
    try {
      await saveAppConfig(rows);
      pushToast("Đã lưu — app sẽ cập nhật trong vài phút, không cần bản build mới");
    } catch {
      pushToast("Không lưu được — tài khoản này cần quyền admin để sửa nội dung ứng dụng");
    } finally {
      setSaving(false);
    }
  }

  if (!rows) return <div style={{ color: "var(--text-secondary)", padding: 20 }}>Đang tải...</div>;

  const missingCount = countMissing(
    rows.flatMap((r) => (FIELD_META[r.key]?.localized === false ? [] : [r.valueEn, r.valueMs])),
  );

  return (
    <SectionCard
      title="Nội dung ứng dụng"
      action={
        <PrimaryBtn onClick={save} disabled={saving}>
          {saving ? "Đang lưu..." : "Lưu thay đổi"}
        </PrimaryBtn>
      }
    >
      <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 18 }}>
        Các nội dung hiển thị trong app mobile mà trước đây phải sửa code + phát hành lại mới đổi được.
        Sửa ở đây là app cập nhật ngay, không cần bản build mới.
        <div style={{ marginTop: 6 }}>
          Ô UK/ML để trống thì app dùng bản dịch sẵn có trong app; chỉ khi không có bản dịch nào
          app mới lùi về bản VN. Điền vào đây là đè lên bản dịch sẵn.
        </div>
        {missingCount > 0 ? (
          <div style={{ marginTop: 8, color: "#9a5b12", fontWeight: 600 }}>
            Còn {missingCount} ô chưa dịch.
          </div>
        ) : null}
      </div>
      {rows.map((row) => {
        const meta = FIELD_META[row.key];
        const multiline = meta?.multiline === true;
        const textareaStyle = { ...inputStyle, minHeight: 108, lineHeight: 1.5, resize: "vertical" as const, fontFamily: "inherit", paddingTop: 10, paddingBottom: 10 };
        const renderField = (
          value: string,
          onChange: (v: string) => void,
          placeholder: string | undefined,
          extraStyle?: CSSProperties,
        ) =>
          multiline ? (
            <textarea
              value={value}
              placeholder={placeholder}
              onChange={(e) => onChange(e.target.value)}
              style={{ ...textareaStyle, ...extraStyle }}
            />
          ) : (
            <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={{ ...inputStyle, ...extraStyle }} />
          );
        return (
          <div key={row.key} style={{ paddingBottom: 18, marginBottom: 18, borderBottom: "1px solid var(--divider)" }}>
            <FieldLabel>{meta?.label ?? row.key}</FieldLabel>
            {meta?.help ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>{meta.help}</div>
            ) : null}
            {renderField(row.valueVi, (v) => update(row.key, { valueVi: v }), meta?.placeholder, { marginBottom: meta?.localized ? 10 : 0 })}
            {meta?.localized !== false ? (
              <div style={{ display: "flex", gap: 10 }}>
                {/* The old caption promised "để trống = dùng bản VN". That is
                    no longer what the app does: as of the 2026-09-16 fix an
                    empty column falls back to the app's own translated string
                    FIRST and only reaches the Vietnamese row if no translation
                    is bundled for that key. Saying otherwise made admins think
                    a blank field was a deliberate Vietnamese choice. */}
                <div style={{ flex: 1 }}>
                  <FieldLabel>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      Bản UK
                      {!row.valueEn.trim() ? <MissingTranslationNote languages={["en"]} /> : null}
                    </span>
                  </FieldLabel>
                  {renderField(row.valueEn, (v) => update(row.key, { valueEn: v }), row.valueVi)}
                </div>
                <div style={{ flex: 1 }}>
                  <FieldLabel>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      Bản ML
                      {!row.valueMs.trim() ? <MissingTranslationNote languages={["ms"]} /> : null}
                    </span>
                  </FieldLabel>
                  {renderField(row.valueMs, (v) => update(row.key, { valueMs: v }), row.valueVi)}
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </SectionCard>
  );
}
