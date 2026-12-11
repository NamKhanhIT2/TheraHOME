// Admin-editable app content (hotline, support email, the Home
// "Hướng dẫn nhanh" video) — see the `app_config` table and WEB Admin's
// "Nội dung ứng dụng" tab. Added 2026-09-04; these values used to be
// hardcoded in the bundle, so changing a phone number meant a store release.
//
// Every read falls back to the built-in default below, so a missing row, an
// offline start or an RLS hiccup can never blank out a visible field.
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { introVideo, supportEmail } from '@/lib/mockData';

export type AppConfigKey =
  | 'support_hotline'
  | 'support_hotline_label'
  | 'support_email'
  | 'home_intro_video_url'
  // The "Gợi ý từ TheraHOME" screen shown after a phase survey is submitted
  // (and re-shown when tapping an already-answered survey). Seeded in vi/en/ms
  // in app_config; admins edit it in WEB Admin's "Nội dung ứng dụng" tab.
  | 'survey_suggestion_title'
  | 'survey_suggestion_body'
  // The upgrade card on Home (src/components/UpgradeCard.tsx). Seeded in
  // vi/en/ms; blank makes the card fall back to the highlighted plan's own
  // name and tagline, so it is never an empty box.
  | 'upgrade_card_title'
  | 'upgrade_card_body'
  // The kill switch for "tập cùng chuyên viên" (app/train/[dayId].tsx).
  // Anything but 'off' leaves it on. It lives here rather than in
  // features.ts because the thing it guards runs native code against a live
  // camera: if it goes wrong on a handset nobody tested, the fix has to be
  // reachable in minutes, and a constant in the bundle is a fix that takes
  // a store release.
  | 'motion_tracking_enabled'
  // How old an install is allowed to be, per platform. `*_min_version`
  // blocks; `*_latest_version` nudges. Both empty = nothing is shown, which
  // is the shipped state — see src/lib/appUpdate.ts for why every unknown
  // resolves to "no update needed". Per platform because the two stores
  // release on their own schedule: Apple approves in a day, Play rolls out
  // over several, and a threshold raised for both at once would block the
  // platform that has not finished shipping.
  | 'ios_min_version'
  | 'ios_latest_version'
  | 'android_min_version'
  | 'android_latest_version'
  // The one-time "Mời bạn bè" introduction (src/components/ReferralIntroPopup.tsx),
  // editable in WEB Admin → Nội dung ứng dụng. 'off' in the first one hides it.
  | 'referral_popup_enabled'
  | 'referral_popup_title'
  | 'referral_popup_body'
  | 'referral_popup_cta'
  // The seasonal skin (src/lib/season.ts): 'noel' turns it on, and the two
  // dates bound it in Vietnam days. All empty = off, the shipped state.
  | 'seasonal_theme'
  | 'seasonal_theme_from'
  | 'seasonal_theme_until';

const DEFAULTS: Record<AppConfigKey, string> = {
  // Empty on purpose: TheraHOME has no hotline yet (2026-09-04), and a
  // placeholder number is worse than none — App Review does dial the
  // contact details. The Help screen hides the row while this is empty, so
  // filling `support_hotline` in WEB Admin brings it back with no rebuild.
  support_hotline: '',
  support_hotline_label: '',
  support_email: supportEmail,
  home_intro_video_url: introVideo,
  // Empty here on purpose: the survey screen passes a localized bundled
  // fallback (via i18n `t()`) to `get()`, and the DB rows are seeded in all
  // three languages — so this flat, language-neutral default is only a last
  // resort if both the row and the caller's fallback are missing.
  survey_suggestion_title: '',
  survey_suggestion_body: '',
  // Empty on purpose: UpgradeCard falls back to the highlighted plan's own
  // name and tagline, which is better copy than anything hardcoded here
  // could be — it already matches whatever is on sale.
  upgrade_card_title: '',
  upgrade_card_body: '',
  // ON by default, deliberately. This is a kill switch, not a way to ship
  // the feature dark and light it up after review — App Review has to see
  // what customers see (Guideline 2.3.1). A build where this feature is not
  // ready goes out with MOTION_TRACKING_ENABLED false in features.ts
  // instead, so the code is genuinely inert rather than hidden.
  motion_tracking_enabled: 'on',
  // Empty, and empty means off. A version gate that defaults to ON would
  // decide, from a bundled constant, that every older install is finished —
  // and a constant cannot be corrected without the release it just blocked.
  ios_min_version: '',
  ios_latest_version: '',
  android_min_version: '',
  android_latest_version: '',
  referral_popup_enabled: 'on',
  // Empty: the popup passes its own translated fallbacks.
  referral_popup_title: '',
  referral_popup_body: '',
  referral_popup_cta: '',
  seasonal_theme: '',
  seasonal_theme_from: '',
  seasonal_theme_until: '',
};

interface ConfigRow {
  key: string;
  value_vi: string | null;
  value_en: string | null;
  value_ms: string | null;
}

/** All settings, resolved for the viewer's language (EN/MS override → VN →
 * built-in default). Cached for the session — these change rarely. */
export function useAppConfig() {
  const language = useAppStore((state) => state.language);
  const query = useQuery({
    queryKey: ['app_config'],
    queryFn: async (): Promise<ConfigRow[]> => {
      const { data, error } = await supabase.from('app_config').select('key, value_vi, value_en, value_ms');
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 5 * 60_000,
  });

  const get = (key: AppConfigKey, fallback?: string): string => {
    const row = query.data?.find((r) => r.key === key);
    const localized = language === 'en' ? row?.value_en : language === 'ms' ? row?.value_ms : null;
    // Vietnamese readers: the admin's VN row IS the content, so it outranks
    // the bundled string — editing it in WEB Admin has to take effect.
    if (language === 'vi') {
      return (row?.value_vi?.trim() || fallback?.trim() || DEFAULTS[key]) as string;
    }
    // English/Malay readers: their own row first, then the caller's already
    // translated `t()` fallback, and only then the Vietnamese row. The old
    // order put value_vi ahead of the fallback, so a row the admin had seeded
    // in Vietnamese only actively overrode perfectly good bundled English —
    // an English UI showing Vietnamese copy (audit 2026-09-16). VN stays last
    // rather than being dropped: for a key with no bundled fallback at all,
    // Vietnamese text still beats an empty field.
    return (localized?.trim() || fallback?.trim() || row?.value_vi?.trim() || DEFAULTS[key]) as string;
  };

  // isReady: the server's rows have arrived. Before that (and offline) `get`
  // answers with built-in defaults, which is fine for text but not for a
  // decision with a side effect, like the seasonal app icon.
  return { get, isLoading: query.isLoading, isReady: query.isSuccess };
}
