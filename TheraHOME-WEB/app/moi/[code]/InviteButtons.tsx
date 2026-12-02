"use client";

// The two store buttons on /moi/<code>. The App Store one copies
// "TheraHOME <code>" first, because iOS gives a freshly installed app no
// other way to know which link brought it; the app reads it once (see
// TheraHOME-APP/src/lib/referralSignin.ts). The visitor's own platform's
// button comes first and is the filled one.
import { useState } from "react";

const button: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 10,
  width: "100%",
  height: 52,
  borderRadius: 14,
  fontSize: 16,
  fontWeight: 700,
  textDecoration: "none",
  border: "1px solid var(--border-input)",
  cursor: "pointer",
  fontFamily: "var(--font-family)",
};

export function InviteButtons({
  code,
  appStore,
  playStore,
  platform,
}: {
  code: string | null;
  appStore: string;
  playStore: string;
  platform: "ios" | "android" | "other";
}) {
  const [copied, setCopied] = useState(false);

  async function openAppStore() {
    if (code) {
      try {
        await navigator.clipboard.writeText(`TheraHOME ${code}`);
        setCopied(true);
      } catch {
        // Clipboard refused: the network match and the typed code remain.
      }
    }
    window.location.href = appStore;
  }

  const ios = (
    <button
      key="ios"
      type="button"
      onClick={() => void openAppStore()}
      style={{
        ...button,
        background: platform === "android" ? "var(--bg-card)" : "var(--color-primary)",
        color: platform === "android" ? "var(--text-primary)" : "var(--text-on-primary)",
        borderColor: platform === "android" ? "var(--border-input)" : "var(--color-primary)",
      }}
    >
      Tải trên App Store (iPhone)
    </button>
  );
  const android = (
    <a
      key="android"
      href={playStore}
      style={{
        ...button,
        background: platform === "android" ? "var(--color-primary)" : "var(--bg-card)",
        color: platform === "android" ? "var(--text-on-primary)" : "var(--text-primary)",
        borderColor: platform === "android" ? "var(--color-primary)" : "var(--border-input)",
      }}
    >
      Tải trên Google Play (Android)
    </a>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 24 }}>
      {platform === "android" ? [android, ios] : [ios, android]}
      {copied ? <p style={{ fontSize: 13, color: "var(--success)", margin: 0 }}>Đã sao chép mã mời, app sẽ tự nhận khi bạn mở lần đầu.</p> : null}
    </div>
  );
}
