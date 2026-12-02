// /moi/<code> — the invite link a TheraHOME customer shares from the app
// (Hồ sơ → Mời bạn bè). TheraHOME-APP migration 202612021400 has the rules.
//
// The page has one job: get the visitor into the app WITH the inviter's
// code, so the person who shared it is rewarded when they sign up.
//   * The visit is logged server-side as a SHA-256 hash of the visitor's
//     IP (`record_referral_click`). If nothing better arrives, a new account
//     signing in from the same network within 48 hours is matched to it.
//     Hashes are deleted after 7 days.
//   * Android: the Google Play link carries `referrer=therahome_ref=<code>`,
//     which the app reads on first run.
//   * iPhone: the App Store button copies "TheraHOME <code>" to the
//     clipboard first; the app reads it once on a brand-new account.
// Light page, outside app/(public), like /app next door.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { supabase } from "@/lib/supabase";
import { getSiteContent } from "@/lib/siteContent";
import { InviteButtons } from "./InviteButtons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "TheraHOME",
  description: "Bạn được mời dùng app TheraHOME: lộ trình chăm sóc cổ vai gáy mỗi ngày, có chuyên viên hướng dẫn.",
};

const CODE_PATTERN = /^TH[A-HJ-NP-Z2-9]{4}$/;
const FALLBACK_PLAY = "https://play.google.com/store/apps/details?id=ai.therahome";

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const valid = CODE_PATTERN.test(code);

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
  if (valid && ip) {
    const ipHash = createHash("sha256").update(ip, "utf8").digest("hex");
    // Best effort: a failed log only means the network match is unavailable.
    await supabase.rpc("record_referral_click", { p_code: code, p_ip_hash: ipHash });
  }

  const { app_links } = await getSiteContent();
  const play = new URL(app_links.playStore || FALLBACK_PLAY);
  if (valid) play.searchParams.set("referrer", `therahome_ref=${code}`);
  const userAgent = h.get("user-agent") ?? "";
  const platform = /android/i.test(userAgent) ? "android" : /iphone|ipad|ipod/i.test(userAgent) ? "ios" : "other";

  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "var(--bg-app)",
        fontFamily: "var(--font-family)",
        color: "var(--text-primary)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--bg-card)",
          borderRadius: 24,
          boxShadow: "var(--shadow-card)",
          padding: "32px 24px",
          textAlign: "center",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the app icon, a static file */}
        <img src="/icon.png" alt="TheraHOME" width={72} height={72} style={{ borderRadius: 18 }} />
        <h1 style={{ fontSize: 24, lineHeight: "30px", fontWeight: 700, margin: "18px 0 8px" }}>Bạn được mời dùng TheraHOME</h1>
        <p style={{ fontSize: 15, lineHeight: "22px", color: "var(--text-secondary)", margin: 0 }}>
          Lộ trình chăm sóc cổ vai gáy mỗi ngày ngay tại nhà: video bài tập, tập cùng chuyên viên qua camera và đội ngũ hỗ trợ
          khi bạn cần.
        </p>
        <InviteButtons
          code={valid ? code : null}
          appStore={app_links.appStore}
          playStore={play.toString()}
          platform={platform}
        />
        {valid ? (
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 18 }}>
            Mã mời của bạn: <strong style={{ letterSpacing: 2, color: "var(--text-primary)" }}>{code}</strong>
            <br />
            Nếu app chưa tự nhận, vào Hồ sơ → Mời bạn bè để nhập mã này.
          </p>
        ) : null}
      </div>
    </main>
  );
}
