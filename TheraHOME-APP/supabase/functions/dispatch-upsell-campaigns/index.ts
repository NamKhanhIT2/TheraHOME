// Runs on a Supabase schedule (for example every five minutes). It turns due
// `upsell_campaigns` records into per-user in-app notifications and then
// sends Expo push notifications to the devices which have registered a token.
// Since 2026-12-10 it also sends due gift-voucher rounds (`voucher_campaigns`,
// 202612102330) the same way — see `dispatchVouchers` below.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-upsell-cron-secret',
};

type Campaign = {
  id: string;
  title: string;
  body: string;
  title_en: string | null;
  body_en: string | null;
  title_ms: string | null;
  body_ms: string | null;
  target: string;
  destination: 'store' | 'home' | 'roadmap' | 'community';
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const expectedSecret = Deno.env.get('UPSELL_CRON_SECRET');
  const customSecretIsValid = !!expectedSecret && request.headers.get('x-upsell-cron-secret') === expectedSecret;
  const serviceRoleIsValid = !!serviceKey && request.headers.get('Authorization') === `Bearer ${serviceKey}`;
  if (!customSecretIsValid && !serviceRoleIsValid) {
    return json({ error: 'unauthorized' }, 401);
  }

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(url, serviceKey!);
    const now = new Date().toISOString();

    // Vouchers first and on their own: a failing upsell campaign below
    // throws out of this run, and must not hold a voucher round back.
    let vouchers: Awaited<ReturnType<typeof dispatchVouchers>> | { error: string };
    try {
      vouchers = await dispatchVouchers(admin);
    } catch (error) {
      console.error('dispatch vouchers failed:', error instanceof Error ? error.message : error);
      vouchers = { error: error instanceof Error ? error.message : String(error) };
    }

    // A terminated run should not permanently strand a campaign in
    // `processing`; re-queue only records that have had no progress for 15m.
    await admin
      .from('upsell_campaigns')
      .update({ status: 'scheduled', processing_started_at: null })
      .eq('status', 'processing')
      .lt('processing_started_at', new Date(Date.now() - 15 * 60_000).toISOString());

    const { data: due, error: dueError } = await admin
      .from('upsell_campaigns')
      .select('id, title, body, title_en, body_en, title_ms, body_ms, target, destination')
      .eq('status', 'scheduled')
      .lte('scheduled_for', now)
      .order('scheduled_for')
      .limit(25);
    if (dueError) throw dueError;

    const results: Array<{ id: string; recipients: number; pushes: number }> = [];
    for (const campaign of (due ?? []) as Campaign[]) {
      // Atomic claim prevents two scheduled invocations from sending the same
      // campaign. If it was cancelled after the select, no row is returned.
      const { data: claimed, error: claimError } = await admin
        .from('upsell_campaigns')
        .update({ status: 'processing', processing_started_at: new Date().toISOString() })
        .eq('id', campaign.id)
        .eq('status', 'scheduled')
        .select('id');
      if (claimError) throw claimError;
      if (!claimed?.length) continue;

      // 'unactivated' (every market), 'unactivated:VN' (one market), or
      // undefined when the target is 'all' or a product id.
      const unactivatedMarket = campaign.target === 'unactivated'
        ? null
        : campaign.target.startsWith('unactivated:') ? campaign.target.slice('unactivated:'.length) : undefined;
      const productTarget = campaign.target === 'all' || unactivatedMarket !== undefined ? undefined : campaign.target;

      try {
        let recipientIds: string[] = [];
        if (campaign.target === 'all') {
          const { data, error } = await admin.from('profiles').select('id').is('deleted_at', null);
          if (error) throw error;
          recipientIds = (data ?? []).map((profile) => profile.id);
        } else if (unactivatedMarket !== undefined) {
          // Customers who signed up but never activated a device: the free
          // trial's audience (2026-11-30). Staff, review and tester accounts
          // are not customers and are left out.
          // `unactivated:<MARKET>` (2026-12-11) keeps it to one market — a
          // profile with no country counts as VN, as everywhere else — so a
          // VN-only offer in VND never reaches a US or Malaysian account.
          // Paged: PostgREST caps a response at 1000 rows, and both lists
          // are heading past that.
          const allRows = async (table: 'profiles' | 'user_programs', columns: string) => {
            const rows: Record<string, string | null>[] = [];
            for (let from = 0; ; from += 1000) {
              let query = admin.from(table).select(columns).range(from, from + 999);
              if (table === 'profiles') query = query.is('deleted_at', null).eq('account_type', 'normal');
              const { data, error } = await query;
              if (error) throw error;
              const page = (data ?? []) as unknown as Record<string, string | null>[];
              rows.push(...page);
              if (page.length < 1000) return rows;
            }
          };
          const [customers, owners] = await Promise.all([allRows('profiles', 'id, country'), allRows('user_programs', 'user_id')]);
          const activated = new Set(owners.map((row) => row.user_id));
          recipientIds = customers
            .filter((row) => unactivatedMarket === null || (row.country ?? 'VN') === unactivatedMarket)
            .map((row) => row.id as string)
            .filter((id) => !activated.has(id));
        } else {
          const { data, error } = await admin.from('user_programs').select('user_id').eq('product_id', campaign.target);
          if (error) throw error;
          recipientIds = (data ?? []).map((program) => program.user_id);
        }
        recipientIds = [...new Set(recipientIds)];

        // Wording follows each recipient's app language (audit 2026-09-05):
        // the EN/MS drafts admin fills were stored but never used here.
        const { data: langRows, error: langError } = recipientIds.length
          ? await admin.from('profiles').select('id, language').in('id', recipientIds)
          : { data: [], error: null };
        if (langError) throw langError;
        const languageByUser = new Map((langRows ?? []).map((row) => [row.id as string, row.language as string | null]));
        const copyFor = (userId: string) => {
          const lang = languageByUser.get(userId);
          if (lang === 'en' && (campaign.title_en || campaign.body_en)) return { title: campaign.title_en || campaign.title, body: campaign.body_en || campaign.body };
          if (lang === 'ms' && (campaign.title_ms || campaign.body_ms)) return { title: campaign.title_ms || campaign.title, body: campaign.body_ms || campaign.body };
          return { title: campaign.title, body: campaign.body };
        };

        if (recipientIds.length) {
          const { data: existingNotifications, error: existingError } = await admin
            .from('notifications')
            .select('user_id')
            .eq('upsell_campaign_id', campaign.id);
          if (existingError) throw existingError;
          const alreadyNotified = new Set((existingNotifications ?? []).map((notification) => notification.user_id));
          const missingRecipients = recipientIds.filter((userId) => !alreadyNotified.has(userId));
          const { error: notificationError } = missingRecipients.length ? await admin.from('notifications').insert(
            missingRecipients.map((user_id) => ({
              user_id,
              type: 'ad',
              title: copyFor(user_id).title,
              body: copyFor(user_id).body,
              related_product_id: productTarget ?? null,
              upsell_campaign_id: campaign.id,
              destination: campaign.destination,
            })),
          ) : { error: null };
          if (notificationError) throw notificationError;
        }

        const { data: tokens, error: tokenError } = recipientIds.length
          ? await admin.from('push_tokens').select('user_id, expo_push_token').in('user_id', recipientIds)
          : { data: [], error: null };
        if (tokenError) throw tokenError;
        const seenTokens = new Set<string>();
        const messages = (tokens ?? []).filter((row) => {
          if (!row.expo_push_token || seenTokens.has(row.expo_push_token)) return false;
          seenTokens.add(row.expo_push_token);
          return true;
        }).map((row) => ({
          to: row.expo_push_token,
          title: copyFor(row.user_id).title,
          body: copyFor(row.user_id).body,
          data: { type: 'ad', campaignId: campaign.id, destination: campaign.destination, productId: productTarget },
          categoryId: 'upsaleoffer',
          sound: 'ting.wav',
          channelId: 'default-v2',
          priority: 'high',
        }));

        await sendExpoPushes(messages);

        const { error: doneError } = await admin
          .from('upsell_campaigns')
          .update({ status: 'sent', processing_started_at: null, sent_at: new Date().toISOString(), recipient_count: recipientIds.length })
          .eq('id', campaign.id);
        if (doneError) throw doneError;
        results.push({ id: campaign.id, recipients: recipientIds.length, pushes: messages.length });
      } catch (error) {
        // Leave it eligible for the next schedule instead of losing a campaign
        // due to a temporary Expo/Supabase network failure.
        await admin.from('upsell_campaigns').update({ status: 'scheduled', processing_started_at: null }).eq('id', campaign.id);
        throw error;
      }
    }
    return json({ processed: results.length, results, vouchers });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});

async function sendExpoPushes(messages: unknown[]) {
  const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  for (let index = 0; index < messages.length; index += 100) {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(messages.slice(index, index + 100)),
    });
    if (!response.ok) throw new Error(`Expo push failed: ${await response.text()}`);
  }
}

/**
 * Sends the gift-voucher rounds that are due (the console's "Voucher" tab).
 * The database does the granting: grant_voucher_campaign() works out the
 * audience, writes one voucher_grants row and one inbox row per customer in a
 * single transaction, and returns only the customers it granted on THIS call,
 * with their copy in their own language. So a round that is re-run after a
 * crash grants nobody twice and pushes nobody twice.
 *
 * A push failure does not put the round back in the queue: the vouchers and
 * the inbox rows already exist, and a re-run would push nobody (everyone is
 * granted). It is recorded in the result and the round is marked sent.
 */
// deno-lint-ignore no-explicit-any
async function dispatchVouchers(admin: any) {
  await admin
    .from('voucher_campaigns')
    .update({ status: 'scheduled', processing_started_at: null })
    .eq('status', 'processing')
    .lt('processing_started_at', new Date(Date.now() - 15 * 60_000).toISOString());

  const { data: due, error: dueError } = await admin
    .from('voucher_campaigns')
    .select('id, destination')
    .eq('status', 'scheduled')
    .eq('enabled', true)
    .lte('send_at', new Date().toISOString())
    .order('send_at')
    .limit(10);
  if (dueError) throw dueError;

  const results: Array<{ id: string; granted: number; pushes: number; pushError?: string }> = [];
  for (const round of (due ?? []) as Array<{ id: string; destination: string }>) {
    const { data: claimed, error: claimError } = await admin
      .from('voucher_campaigns')
      .update({ status: 'processing', processing_started_at: new Date().toISOString() })
      .eq('id', round.id)
      .eq('status', 'scheduled')
      .select('id');
    if (claimError) throw claimError;
    if (!claimed?.length) continue;

    let granted: Array<{ user_id: string; title: string; body: string }>;
    try {
      const { data, error } = await admin.rpc('grant_voucher_campaign', { p_id: round.id });
      if (error) throw error;
      granted = (data ?? []) as typeof granted;
    } catch (error) {
      await admin.from('voucher_campaigns').update({ status: 'scheduled', processing_started_at: null }).eq('id', round.id);
      throw error;
    }

    let pushes = 0;
    let pushError: string | undefined;
    try {
      const copyByUser = new Map(granted.map((row) => [row.user_id, row]));
      const userIds = [...copyByUser.keys()];
      const tokens: Array<{ user_id: string; expo_push_token: string | null }> = [];
      for (let index = 0; index < userIds.length; index += 200) {
        const { data, error } = await admin
          .from('push_tokens')
          .select('user_id, expo_push_token')
          .in('user_id', userIds.slice(index, index + 200));
        if (error) throw error;
        tokens.push(...(data ?? []));
      }
      const seen = new Set<string>();
      const messages = tokens.filter((row) => {
        if (!row.expo_push_token || seen.has(row.expo_push_token)) return false;
        seen.add(row.expo_push_token);
        return true;
      }).map((row) => ({
        to: row.expo_push_token,
        title: copyByUser.get(row.user_id)?.title,
        body: copyByUser.get(row.user_id)?.body,
        data: { type: 'ad', destination: round.destination, voucherCampaignId: round.id },
        categoryId: 'upsaleoffer',
        sound: 'ting.wav',
        channelId: 'default-v2',
        priority: 'high',
      }));
      // Batch by batch: one batch Expo refuses must not leave the rest of
      // the round unpushed (the round is marked sent either way).
      const failures: string[] = [];
      for (let index = 0; index < messages.length; index += 100) {
        const batch = messages.slice(index, index + 100);
        try {
          await sendExpoPushes(batch);
          pushes += batch.length;
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error));
        }
      }
      if (failures.length > 0) throw new Error(failures.join(' | '));
    } catch (error) {
      pushError = error instanceof Error ? error.message : String(error);
      console.error('voucher push failed:', round.id, pushError);
    }

    const { count, error: countError } = await admin
      .from('voucher_grants')
      .select('id', { count: 'exact', head: true })
      .eq('campaign_id', round.id);
    if (countError) throw countError;
    const { error: doneError } = await admin
      .from('voucher_campaigns')
      .update({ status: 'sent', processing_started_at: null, sent_at: new Date().toISOString(), recipient_count: count ?? granted.length })
      .eq('id', round.id);
    if (doneError) throw doneError;
    results.push({ id: round.id, granted: granted.length, pushes, ...(pushError ? { pushError } : {}) });
  }
  return { processed: results.length, results };
}

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
