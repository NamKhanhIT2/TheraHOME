// The live launch popups (`app_popups`, see src/lib/appPopups.ts). One small
// request per launch: RLS returns only the switched-on rows inside their
// window, so the list is usually empty or one row. Cached for half an hour;
// focusManager (app/_layout.tsx) refetches it when the app comes back after
// that, which is how a popup switched on mid-day reaches a phone left open.
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { AppPopup } from '@/lib/appPopups';

interface AppPopupRow {
  id: string;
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
}

function fromRow(row: AppPopupRow): AppPopup {
  const aspect = row.image_aspect == null ? null : Number(row.image_aspect);
  return {
    id: row.id,
    market: row.market as AppPopup['market'],
    audience: row.audience as AppPopup['audience'],
    layout: row.layout as AppPopup['layout'],
    imageUrl: row.image_url,
    imageAspect: aspect && Number.isFinite(aspect) && aspect > 0 ? aspect : null,
    title: row.title,
    body: row.body,
    ctaLabel: row.cta_label,
    linkKind: row.link_kind as AppPopup['linkKind'],
    linkTarget: row.link_target,
    frequency: row.frequency as AppPopup['frequency'],
    priority: row.priority ?? 0,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
  };
}

export function useAppPopups(enabled: boolean) {
  return useQuery({
    queryKey: ['app_popups'],
    enabled,
    queryFn: async (): Promise<AppPopup[]> => {
      const { data, error } = await supabase
        .from('app_popups' as never)
        .select(
          'id, market, audience, layout, image_url, image_aspect, title, body, cta_label, link_kind, link_target, frequency, priority, starts_at, ends_at',
        );
      if (error) throw error;
      return ((data ?? []) as unknown as AppPopupRow[]).map(fromRow);
    },
    staleTime: 30 * 60_000,
    // A missing table (an app update reaching a database without the
    // migration) or a dropped connection means no popup, not a retry storm.
    retry: false,
  });
}

/** Fire-and-forget: how often a popup was shown and tapped, for the
 * console's numbers. A failure costs a count, never the customer's tap. */
export function recordAppPopupEvent(popupId: string, kind: 'view' | 'click') {
  void supabase
    .rpc('record_app_popup_event' as never, { p_popup_id: popupId, p_kind: kind } as never)
    .then(({ error }) => {
      if (error && __DEV__) console.warn('app popup event not recorded:', error.message);
    });
}
