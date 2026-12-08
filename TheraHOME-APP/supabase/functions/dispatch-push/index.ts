// `npm:` is resolved by Supabase Edge Runtime's package cache. The JSR
// registry may reject anonymous manifest fetches during CLI bundling.
import { createClient } from 'npm:@supabase/supabase-js@2';

// Push copy is built PER RECIPIENT (owner rule 2026-09-05): wording follows
// the recipient's app language (profiles.language); which market variant of
// an official post they get — and whether they get it at all — follows
// their market (profiles.country). v25 and earlier sent one Vietnamese
// message to everyone and ignored the WEB composer's targetMarkets/titleUs.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type Lang = 'vi' | 'en' | 'ms';
type Market = 'VN' | 'US' | 'MALAY';

type RequestBody =
  | {
      mode: 'broadcast'; userIds?: string[]; all?: boolean; title: string; body: string; data?: Record<string, unknown>;
      targetMarkets?: Market[]; titleUs?: string; bodyUs?: string; titleMalay?: string; bodyMalay?: string;
    }
  // `alert: 'order'` only changes the title staff see: an order and a
  // question both arrive as a message on the same thread, and on a lock
  // screen the title is most of what gets read.
  | { mode: 'chat'; threadId: string; senderType: 'user' | 'specialist'; preview?: string; attachment?: boolean; alert?: 'order' }
  // A customer is ringing the support line. Reaches staff whose app is not
  // in the foreground — a foreground one is already rung over Realtime.
  | { mode: 'call'; callId: string }
  // Admin published a roadmap: tell every customer who owns that device.
  | { mode: 'roadmap_ready'; productId: string }
  | { mode: 'social'; event: 'reaction' | 'comment' | 'reply'; postId: string; commentId?: string; parentCommentId?: string; targetType?: 'post' | 'comment'; preview?: string };

const COPY: Record<Lang, {
  someone: string; reactedPost: (a: string) => string; reactedComment: (a: string) => string; openToSee: string;
  commented: (a: string) => string; replied: (a: string) => string; openComment: string;
  supportTeam: string; newMessage: string; sentImage: string;
}> = {
  vi: {
    someone: 'Ai đó',
    reactedPost: (a) => `${a} đã bày tỏ cảm xúc về bài viết của bạn`,
    reactedComment: (a) => `${a} đã bày tỏ cảm xúc về bình luận của bạn`,
    openToSee: 'Mở TheraHOME để xem',
    commented: (a) => `${a} đã bình luận bài viết của bạn`,
    replied: (a) => `${a} đã trả lời một bình luận`,
    openComment: 'Mở TheraHOME để xem bình luận',
    supportTeam: 'Đội ngũ hỗ trợ TheraHOME',
    newMessage: 'Bạn có một tin nhắn mới',
    sentImage: 'Đã gửi một ảnh',
  },
  en: {
    someone: 'Someone',
    reactedPost: (a) => `${a} reacted to your post`,
    reactedComment: (a) => `${a} reacted to your comment`,
    openToSee: 'Open TheraHOME to see it',
    commented: (a) => `${a} commented on your post`,
    replied: (a) => `${a} replied to a comment`,
    openComment: 'Open TheraHOME to see the comment',
    supportTeam: 'TheraHOME Support Team',
    newMessage: 'You have a new message',
    sentImage: 'Sent a photo',
  },
  ms: {
    someone: 'Seseorang',
    reactedPost: (a) => `${a} bertindak balas terhadap siaran anda`,
    reactedComment: (a) => `${a} bertindak balas terhadap komen anda`,
    openToSee: 'Buka TheraHOME untuk melihat',
    commented: (a) => `${a} mengulas siaran anda`,
    replied: (a) => `${a} membalas satu komen`,
    openComment: 'Buka TheraHOME untuk melihat komen',
    supportTeam: 'Pasukan Sokongan TheraHOME',
    newMessage: 'Anda mempunyai mesej baharu',
    sentImage: 'Menghantar gambar',
  },
};

// Legacy clients still send this literal instead of `attachment: true`.
const LEGACY_IMAGE_PREVIEW = 'Đã gửi một ảnh';

function asLang(value: unknown): Lang {
  return value === 'en' || value === 'ms' ? value : 'vi';
}
function marketOf(country: unknown, language: Lang): Market {
  if (country === 'US' || country === 'MALAY' || country === 'VN') return country;
  return language === 'en' ? 'US' : language === 'ms' ? 'MALAY' : 'VN';
}

interface Recipient { id: string; lang: Lang; market: Market }
interface Message { title: string; body: string }

/**
 * Every account that should be rung as staff.
 *
 * Reads the `staff_user_ids()` RPC rather than querying
 * `web_access_contacts` here. That query — the one this function used to
 * inline — missed every real staff account on this project, because they are
 * staff by `profiles.account_type` and their contact rows carry an empty
 * `roles` array. The result was zero recipients for support-message pushes.
 * `current_web_roles()` always honoured both sources; now one function does,
 * and both callers read it. See 202610111300_staff_user_ids_single_source.sql.
 */
// deno-lint-ignore no-explicit-any
async function staffRecipientIds(admin: any): Promise<string[]> {
  const { data, error } = await admin.rpc("staff_user_ids");
  if (error) throw error;
  // The RPC returns a set of uuids, which PostgREST gives back either as bare
  // strings or as single-key rows depending on the client version.
  return (data ?? [])
    .map((row: unknown) => (typeof row === "string" ? row : (row as { staff_user_ids?: string })?.staff_user_ids))
    .filter((id: unknown): id is string => typeof id === "string" && id.length > 0);
}

/**
 * Who a customer's CALL rings: the two admin accounts only (owner,
 * 2026-12-06), not every staff account. See
 * 202612061100_only_the_two_admins_take_visit_calls.sql. Support-chat pushes
 * still go to `staffRecipientIds`.
 */
// deno-lint-ignore no-explicit-any
async function callAnswererIds(admin: any): Promise<string[]> {
  const { data, error } = await admin.rpc("call_answerer_ids");
  if (error) throw error;
  return (data ?? [])
    .map((row: unknown) => (typeof row === "string" ? row : (row as { call_answerer_ids?: string })?.call_answerer_ids))
    .filter((id: unknown): id is string => typeof id === "string" && id.length > 0);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authorization = request.headers.get('Authorization') ?? '';
    const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
    const admin = createClient(url, serviceKey);
    // The token is passed explicitly, which is the documented form and the
    // only one that does not depend on the client having a stored session.
    //
    // Not a fix for a library bug, despite how it looked on 2026-10-19: for
    // hours every call from one device came back 401 and `getUser()` said
    // "Auth session missing!", which reads like the library losing the
    // token. It was not. The Auth server was answering 403
    // `session_not_found` — a correctly signed, unexpired token whose
    // session row had been deleted — and the library rendered that as a
    // missing session. The same code answered 200 all along for every
    // device whose session still existed.
    //
    // Worth keeping anyway: it removes a dependency on where the library
    // looks for the token, and it costs nothing.
    const { data: { user }, error: userError } = await callerClient.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (userError || !user) return json({ error: 'unauthorized' }, 401);

    const input = await request.json() as RequestBody;
    const { data: callerRoles } = await callerClient.rpc('current_web_roles');
    const isStaff = Array.isArray(callerRoles) && (callerRoles.includes('admin') || callerRoles.includes('cskh'));

    let recipientIds: string[] = [];
    let data: Record<string, unknown> = {};
    // Decided once the recipients' language/market are known.
    let compose: (recipient: Recipient) => Message | null = () => null;

    if (input.mode === 'broadcast') {
      if (!isStaff) return json({ error: 'staff_required' }, 403);
      if (input.all) {
        const { data: profiles, error } = await admin.from('profiles').select('id').is('deleted_at', null);
        if (error) throw error;
        recipientIds = (profiles ?? []).map((profile) => profile.id);
      } else recipientIds = input.userIds ?? [];
      data = input.data ?? {};
      const targets = input.targetMarkets?.length ? input.targetMarkets : null;
      compose = (recipient) => {
        if (targets && !targets.includes(recipient.market)) return null;
        if (recipient.market === 'US' && (input.titleUs || input.bodyUs)) return { title: input.titleUs || input.title, body: input.bodyUs || input.body };
        if (recipient.market === 'MALAY' && (input.titleMalay || input.bodyMalay)) return { title: input.titleMalay || input.title, body: input.bodyMalay || input.body };
        return { title: input.title, body: input.body };
      };
    } else if (input.mode === 'roadmap_ready') {
      if (!isStaff) return json({ error: 'staff_required' }, 403);
      const { data: product, error: productError } = await admin.from('products').select('id, name, name_en, name_ms').eq('id', input.productId).single();
      if (productError) throw productError;
      const { data: owners, error: ownersError } = await admin
        .from('user_programs')
        .select('user_id, profiles!inner(account_type)')
        .eq('product_id', input.productId);
      if (ownersError) throw ownersError;
      recipientIds = (owners ?? [])
        // deno-lint-ignore no-explicit-any
        .filter((row: any) => !['review', 'admin', 'cskh'].includes(row.profiles?.account_type))
        // deno-lint-ignore no-explicit-any
        .map((row: any) => row.user_id as string);
      data = { type: 'roadmap_ready', productId: input.productId };
      const nameFor = (lang: Lang) => (lang === 'en' ? product.name_en : lang === 'ms' ? product.name_ms : null) || product.name;
      compose = (r) => ({
        title: r.lang === 'en' ? `Your ${nameFor('en')} roadmap is ready` : r.lang === 'ms' ? `Pelan ${nameFor('ms')} anda sudah sedia` : `Lộ trình ${nameFor('vi')} đã sẵn sàng`,
        body: r.lang === 'en' ? 'The exercise videos are live. Open the Roadmap tab to start Day 1.' : r.lang === 'ms' ? 'Video senaman telah tersedia. Buka tab Pelan untuk memulakan Hari 1.' : 'Video bài tập đã có. Mở tab Lộ trình để bắt đầu Ngày 1 nhé.',
      });
    } else if (input.mode === 'social') {
      const { data: post, error: postError } = await admin
        .from('community_posts')
        .select('author_id')
        .eq('id', input.postId)
        .eq('hidden', false)
        .single();
      if (postError) throw postError;

      const { data: actor } = await admin.from('profiles').select('full_name').eq('id', user.id).single();
      const actorName = actor?.full_name?.trim() || null;
      const preview = input.preview?.slice(0, 180) || '';
      if (input.event === 'reaction') {
        if (input.targetType === 'comment' && input.commentId) {
          const { data: reaction } = await admin.from('comment_likes').select('comment_id').eq('comment_id', input.commentId).eq('user_id', user.id).maybeSingle();
          if (!reaction) return json({ error: 'reaction_required' }, 403);
          const { data: comment } = await admin.from('post_comments').select('author_id, parent_comment_id').eq('id', input.commentId).single();
          recipientIds = comment?.author_id ? [comment.author_id] : [];
          data = { type: input.event, postId: input.postId, commentId: input.commentId, ...(comment?.parent_comment_id ? { parentCommentId: comment.parent_comment_id } : {}) };
          compose = (r) => ({ title: COPY[r.lang].reactedComment(actorName ?? COPY[r.lang].someone), body: preview || COPY[r.lang].openToSee });
        } else {
          const { data: reaction } = await admin.from('post_likes').select('post_id').eq('post_id', input.postId).eq('user_id', user.id).maybeSingle();
          if (!reaction) return json({ error: 'reaction_required' }, 403);
          recipientIds = post.author_id ? [post.author_id] : [];
          data = { type: input.event, postId: input.postId };
          compose = (r) => ({ title: COPY[r.lang].reactedPost(actorName ?? COPY[r.lang].someone), body: preview || COPY[r.lang].openToSee });
        }
      } else {
        let commentQuery = admin.from('post_comments').select('id').eq('post_id', input.postId).eq('author_id', user.id);
        commentQuery = input.commentId
          ? commentQuery.eq('id', input.commentId)
          : input.parentCommentId
            ? commentQuery.eq('parent_comment_id', input.parentCommentId)
            : commentQuery.is('parent_comment_id', null);
        const { data: authoredComment } = await commentQuery.order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (!authoredComment) return json({ error: 'comment_required' }, 403);

        recipientIds = post.author_id ? [post.author_id] : [];
        if (input.event === 'reply' && input.parentCommentId) {
          const { data: parent } = await admin.from('post_comments').select('author_id').eq('id', input.parentCommentId).single();
          if (parent?.author_id) recipientIds.push(parent.author_id);
        }
        const isReply = input.event === 'reply';
        data = {
          type: input.event,
          postId: input.postId,
          ...(input.commentId ? { commentId: input.commentId } : {}),
          ...(input.parentCommentId ? { parentCommentId: input.parentCommentId } : {}),
        };
        compose = (r) => ({
          title: isReply ? COPY[r.lang].replied(actorName ?? COPY[r.lang].someone) : COPY[r.lang].commented(actorName ?? COPY[r.lang].someone),
          body: preview || COPY[r.lang].openComment,
        });
      }
      recipientIds = recipientIds.filter((recipientId) => recipientId !== user.id);
    } else if (input.mode === 'call') {
      // The row is the authority on who is calling, not the request body: a
      // client cannot make this ring for a call it did not place.
      const { data: call, error: callError } = await admin
        .from('calls')
        .select('id, caller_id, callee_id, status, media')
        .eq('id', input.callId)
        .single();
      if (callError) throw callError;
      if (call.caller_id !== user.id) return json({ error: 'caller_required' }, 403);
      // Nothing to ring for a call that is already answered, declined or
      // timed out — a late push would wake someone for a finished call.
      if (call.status !== 'ringing') return json({ sent: 0, reason: 'not_ringing' });

      const isVideo = call.media === 'video';
      // The Android background task raises the system call screen from this
      // payload alone — it runs headless, with no session and no time for a
      // database read — so the name and the media type have to travel with
      // the push or the lock screen shows a generic "Khách hàng".
      const { data: callerProfile } = await admin
        .from('profiles').select('full_name').eq('id', user.id).maybeSingle();
      const callerDisplayName = callerProfile?.full_name?.trim() || 'Khách hàng';
      data = {
        type: 'call',
        callId: call.id,
        media: call.media,
        callerName: call.callee_id ? 'Chuyên viên TheraHOME' : callerDisplayName,
      };

      // The copy below is NOT what the recipient sees any more — a call push
      // is delivered silently (see the message build). It is kept because
      // `compose` returning a value is what marks a recipient as wanted, and
      // because the Android fallback notification, raised by the app when the
      // telecom account is switched off, needs the same words.
      if (call.callee_id) {
        // CSKH is calling a customer back. Ringing every staff phone here —
        // which is what this branch did before two-way calling — would wake
        // the whole team and never reach the person actually being called.
        recipientIds = [call.callee_id as string];
        compose = (r) => ({
          title: r.lang === 'en'
            ? 'Your TheraHOME specialist is calling'
            : r.lang === 'ms'
              ? 'Pakar TheraHOME sedang menghubungi anda'
              : isVideo ? 'Chuyên viên TheraHOME đang gọi video' : 'Chuyên viên TheraHOME đang gọi cho bạn',
          body: r.lang === 'en'
            ? 'Open TheraHOME to answer the video call'
            : r.lang === 'ms'
              ? 'Buka TheraHOME untuk menjawab panggilan video'
              : 'Mở ứng dụng để trả lời cuộc gọi video',
        });
      } else {
        // A customer ringing for their visit: the two admins' phones.
        recipientIds = await callAnswererIds(admin);
        // Staff read Vietnamese, same as the support-message push below.
        compose = () => ({
          title: isVideo ? 'Cuộc gọi video đến' : 'Cuộc gọi đến',
          body: `${callerDisplayName} đang gọi video cho chuyên viên`,
        });
      }
    } else {
      const { data: thread, error } = await admin.from('chat_threads').select('user_id').eq('id', input.threadId).single();
      if (error) throw error;
      const rawPreview = input.preview?.slice(0, 180) || '';
      const isAttachment = input.attachment === true || rawPreview === LEGACY_IMAGE_PREVIEW;
      data = { type: 'chat', threadId: input.threadId };
      if (input.senderType === 'specialist') {
        if (!isStaff) return json({ error: 'staff_required' }, 403);
        recipientIds = [thread.user_id];
        compose = (r) => ({ title: COPY[r.lang].supportTeam, body: isAttachment ? COPY[r.lang].sentImage : rawPreview || COPY[r.lang].newMessage });
      } else {
        if (thread.user_id !== user.id) return json({ error: 'thread_owner_required' }, 403);
        recipientIds = await staffRecipientIds(admin);
        // Staff read Vietnamese.
        const staffTitle = input.alert === 'order' ? 'Đơn hàng mới' : 'Tin nhắn hỗ trợ mới';
        compose = () => ({ title: staffTitle, body: isAttachment ? COPY.vi.sentImage : rawPreview || COPY.vi.newMessage });
      }
    }

    recipientIds = [...new Set(recipientIds)].filter(Boolean);
    if (!recipientIds.length) return json({ sent: 0 });

    const { data: profiles, error: profileError } = await admin.from('profiles').select('id, language, country').in('id', recipientIds);
    if (profileError) throw profileError;
    const recipients = new Map<string, Recipient>();
    for (const p of profiles ?? []) {
      const lang = asLang(p.language);
      recipients.set(p.id, { id: p.id, lang, market: marketOf(p.country, lang) });
    }

    const { data: tokens, error: tokenError } = await admin.from('push_tokens').select('user_id, expo_push_token').in('user_id', recipientIds);
    if (tokenError) throw tokenError;
    const seen = new Set<string>();
    const messages: Array<Record<string, unknown>> = [];
    for (const row of tokens ?? []) {
      if (!row.expo_push_token || seen.has(row.expo_push_token)) continue;
      const recipient = recipients.get(row.user_id) ?? { id: row.user_id, lang: 'vi' as Lang, market: 'VN' as Market };
      const message = compose(recipient);
      if (!message) continue;
      seen.add(row.expo_push_token);
      // A CALL carries no title, body or sound.
      //
      // It used to carry all three, so an incoming call arrived as a banner
      // AND a call screen — two notifications for one event, which is not
      // what Messenger or Zalo do and not what a phone call looks like. The
      // push still has to be SENT, because on Android it is the thing that
      // wakes the headless task that raises the telecom screen; it just must
      // not draw anything itself. `_contentAvailable` is what makes
      // expo-notifications hand it to that task and show nothing, exactly as
      // `dispatch-call-cancel` already does for the other direction.
      //
      // iOS does not need it to ring at all — PushKit does that — so there a
      // silent push is pure redundancy rather than a second alert.
      const isCall = input.mode === 'call';
      messages.push({
        to: row.expo_push_token,
        ...(isCall
          ? { _contentAvailable: true }
          : { title: message.title, body: message.body, sound: 'ting.wav' }),
        data,
        // A call rings on its own Android channel, so staff can give it a
        // louder sound (and a DND override) without touching every other
        // TheraHOME notification. See ANDROID_CALL_CHANNEL_ID in
        // src/lib/pushNotifications.ts.
        channelId: input.mode === 'call' ? 'calls-v1' : 'default-v2',
        priority: 'high',
        // iOS: a time-sensitive interruption level breaks through Focus
        // modes, which is the point of a ringing phone. Ignored elsewhere.
        //
        // KEBAB-CASE. Expo's enum is 'active' | 'critical' | 'passive' |
        // 'time-sensitive', and it rejects the whole REQUEST — not the one
        // field — for a camelCase value. Written 'timeSensitive' it took
        // every call push down with a VALIDATION_ERROR while chat pushes,
        // which never set this field, kept working: exactly the shape that
        // makes a bug look like a flaky network.
        ...(input.mode === 'call' ? { interruptionLevel: 'time-sensitive' } : {}),
      });
    }
    if (!messages.length) return json({ sent: 0 });

    const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
    const tickets: unknown[] = [];
    for (let index = 0; index < messages.length; index += 100) {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify(messages.slice(index, index + 100)),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(JSON.stringify(result));
      tickets.push(result);
    }
    return json({ sent: messages.length, tickets });
  } catch (error) {
    // Logged, not just returned. This threw on every call for days and the
    // only trace was a 500 in the edge log — the reason Expo gave was
    // swallowed here, so nothing in Supabase could say what was wrong.
    console.error('dispatch-push failed:', error);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
