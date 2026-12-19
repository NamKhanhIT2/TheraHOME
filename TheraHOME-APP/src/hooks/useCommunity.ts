// Phase 4: real community feed backed by Supabase Realtime — posts, likes,
// saves, nested comment replies, image upload via Storage. Replaces
// the Phase 1 mock store's communityPosts/savedPostIds and their actions.
// See CLAUDE.md.
//
// `community_posts`/`post_comments` carry denormalized `author_name`/
// `author_avatar_url` columns (set by a DB trigger on insert) because
// `profiles` RLS only allows selecting your own row — there's no public
// directory of other users to join against client-side.
import { useEffect, useRef } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image as ExpoImage } from 'expo-image';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { supabase } from '@/lib/supabase';
import { isVideoUri } from '@/lib/mediaKind';
import { useAppStore, type AppLanguage } from '@/store/useAppStore';
import { useMarket, type StoreMarket } from '@/hooks/useMarket';
import { translate, type TranslationKey } from '@/lib/i18n';
import { errorMessage } from '@/lib/errorMessage';
import { ownDataStaleTime } from '@/lib/queryFreshness';

export type PostType = 'text' | 'image' | 'progress' | 'exercise' | 'checkin';
export type PostReaction = 'heart' | 'like' | 'haha' | 'celebrate' | 'support';

// Emoji + key are language-independent — only the display label varies,
// resolved on demand via `reactionLabel()` below rather than baked into
// this array, so every reaction anywhere in the app (action bar, picker
// tray, accessibility text) reads in the viewer's own language.
export const POST_REACTIONS: { key: PostReaction; emoji: string }[] = [
  { key: 'like', emoji: '👍' },
  { key: 'heart', emoji: '❤️' },
  { key: 'support', emoji: '💪' },
  // Existing database keys are retained for compatibility; the display names
  // are tuned to the calmer, encouraging Community experience.
  { key: 'haha', emoji: '😊' },
  { key: 'celebrate', emoji: '👏' },
];

const REACTION_LABEL_KEY: Record<PostReaction, TranslationKey> = {
  like: 'reactionLike',
  heart: 'reactionHeart',
  support: 'reactionSupport',
  haha: 'reactionHaha',
  celebrate: 'reactionCelebrate',
};

export function reactionLabel(key: PostReaction, language: AppLanguage): string {
  return translate(language, REACTION_LABEL_KEY[key]);
}

const emptyReactionCounts = (): Record<PostReaction, number> => ({
  heart: 0,
  like: 0,
  haha: 0,
  celebrate: 0,
  support: 0,
});

/** Frozen at share time (see useCreatePost) — never recomputed from live
 * data, so a shared card always shows what the user actually saw. */
export interface ProgressSnapshot {
  productName: string;
  dayNumber: number;
  totalDays: number;
  daysCompleted: number;
  streak: number;
  painBefore: number | null;
  painAfter: number | null;
}

export interface CommunityPostRow {
  id: string;
  authorId: string | null;
  isOfficial: boolean;
  authorName: string;
  authorAvatarUrl: string | null;
  title: string | null;
  text: string;
  imageUrl: string | null;
  mediaUrls: string[];
  mediaFeedUrls: string[];
  mediaThumbnailUrls: string[];
  mediaPosterUrls: string[];
  mediaWidths: number[];
  mediaHeights: number[];
  tag: string | null;
  dayMilestone: number | null;
  phaseMilestone: string | null;
  likesCount: number;
  reactionCounts: Record<PostReaction, number>;
  commentsCount: number;
  savesCount: number;
  pinned: boolean;
  // Only meaningful while `pinned` — staff can curate a shorter/different
  // title, content, and thumbnail for the pinned-card placement (Home's
  // "Gợi ý cho bạn" and Community's pinned slot) than the post's own raw
  // fields. Null unless staff set one when pinning; see `pinnedDisplay()`
  // below for the fallback-to-raw-post-fields resolution.
  pinnedTitle: string | null;
  pinnedContent: string | null;
  /** Which markets this pin is live in. null = every market the post
   * targets (pins predate per-market pinning). */
  pinnedMarkets: string[] | null;
  pinnedThumbnailUrl: string | null;
  postType: PostType;
  progressSnapshot: ProgressSnapshot | null;
  createdAt: string;
  /** Moderation state. RLS only ever returns non-'approved' rows to their
   * own author (and staff) — used to render the author's own "Chờ duyệt" /
   * "Không được duyệt" badge in the feed. */
  status: 'pending' | 'approved' | 'rejected';
}

/** Resolves what an "article card" (Home's "Gợi ý cho bạn", Community's
 * pinned slot) should actually show for a pinned post — staff's curated
 * override when set, otherwise the post's own title/text/first image. */
/** A pin only occupies the pinned slot in the markets it was pinned FOR —
 * `pinnedMarkets` null means every market the post reaches (pins created
 * before per-market pinning). */
export function isPinnedForMarket(post: CommunityPostRow, market: StoreMarket): boolean {
  if (!post.pinned) return false;
  return !post.pinnedMarkets?.length || post.pinnedMarkets.includes(market);
}

export function pinnedDisplay(post: CommunityPostRow): { title: string; content: string; thumbnailUrl: string | null } {
  return {
    title: post.pinnedTitle || post.title || post.text,
    content: post.pinnedContent || post.text,
    thumbnailUrl: post.pinnedThumbnailUrl || post.imageUrl || post.mediaUrls[0] || null,
  };
}

interface RawPost {
  id: string;
  author_id: string | null;
  is_official: boolean;
  author_name: string | null;
  author_avatar_url: string | null;
  title: string | null;
  text: string;
  image_url: string | null;
  media_urls: string[] | null;
  media_feed_urls: string[] | null;
  media_thumbnail_urls: string[] | null;
  media_poster_urls: string[] | null;
  media_widths: number[] | null;
  media_heights: number[] | null;
  tag: string | null;
  day_milestone: number | null;
  phase_milestone: string | null;
  likes_count: number;
  comments_count: number;
  saves_count: number;
  pinned: boolean;
  pinned_title: string | null;
  pinned_content: string | null;
  pinned_markets: string[] | null;
  pinned_title_us: string | null;
  pinned_content_us: string | null;
  pinned_thumbnail_url_us: string | null;
  pinned_title_malay: string | null;
  pinned_content_malay: string | null;
  pinned_thumbnail_url_malay: string | null;
  pinned_thumbnail_url: string | null;
  post_type: string;
  progress_snapshot: ProgressSnapshot | null;
  created_at: string;
  status: string;
  target_markets: string[] | null;
  title_us: string | null;
  text_us: string | null;
  title_malay: string | null;
  text_malay: string | null;
}

/** Resolves an official post's market-specific title/text — falls back to
 * the base (VN/default) content whenever the viewer's own market has no
 * variant, which covers both an untargeted post (target_markets null,
 * shown everywhere with just its base content) and a targeted post whose
 * variant for this market simply isn't filled in. */
function resolvePostMarketContent(r: RawPost, market: StoreMarket): { title: string | null; text: string } {
  // Each field falls back on its own. Keying the whole variant off the TITLE
  // meant a post translated in the body but left title-less served the
  // Vietnamese body to UK/ML readers — a title is optional on these posts,
  // so that combination is legitimate, not a half-filled mistake.
  if (market === 'US' && (r.title_us || r.text_us)) {
    return { title: r.title_us ?? r.title, text: r.text_us || r.text };
  }
  if (market === 'MALAY' && (r.title_malay || r.text_malay)) {
    return { title: r.title_malay ?? r.title, text: r.text_malay || r.text };
  }
  return { title: r.title, text: r.text };
}

function mediaOrLegacyImage(media: string[] | null | undefined, imageUrl: string | null): string[] {
  if (media?.length) return media;
  return imageUrl ? [imageUrl] : [];
}

function mapPost(r: RawPost, market: StoreMarket, reactionCounts = emptyReactionCounts()): CommunityPostRow {
  const { title, text } = resolvePostMarketContent(r, market);
  return {
    id: r.id,
    authorId: r.author_id,
    isOfficial: r.is_official,
    authorName: r.is_official ? 'TheraHOME' : (r.author_name ?? translate(useAppStore.getState().language, 'anonymous')),
    authorAvatarUrl: r.is_official ? null : r.author_avatar_url,
    title,
    text,
    imageUrl: r.image_url,
    // `image_url` is the single-image column CSKH's post editor writes (the
    // app's own composer writes `media_urls`). Nothing rendered `image_url`,
    // so an image staff attached to an official post was invisible in the
    // feed. Treat it as a one-item media array when there is no real media,
    // never overwriting a member's uploads.
    mediaUrls: mediaOrLegacyImage(r.media_urls, r.image_url),
    mediaFeedUrls: r.media_feed_urls?.length ? r.media_feed_urls : mediaOrLegacyImage(r.media_urls, r.image_url),
    mediaThumbnailUrls: r.media_thumbnail_urls?.length ? r.media_thumbnail_urls : mediaOrLegacyImage(r.media_urls, r.image_url),
    mediaPosterUrls: r.media_poster_urls ?? [],
    mediaWidths: r.media_widths ?? [],
    mediaHeights: r.media_heights ?? [],
    tag: r.tag,
    dayMilestone: r.day_milestone,
    phaseMilestone: r.phase_milestone,
    likesCount: r.likes_count,
    reactionCounts,
    commentsCount: r.comments_count,
    savesCount: r.saves_count,
    pinned: r.pinned,
    pinnedTitle: (market === 'US' ? r.pinned_title_us : market === 'MALAY' ? r.pinned_title_malay : null) || r.pinned_title,
    pinnedContent: (market === 'US' ? r.pinned_content_us : market === 'MALAY' ? r.pinned_content_malay : null) || r.pinned_content,
    pinnedMarkets: r.pinned_markets,
    pinnedThumbnailUrl: (market === 'US' ? r.pinned_thumbnail_url_us : market === 'MALAY' ? r.pinned_thumbnail_url_malay : null) || r.pinned_thumbnail_url,
    postType: (r.post_type as PostType) ?? 'text',
    progressSnapshot: r.progress_snapshot,
    createdAt: r.created_at,
    status: (r.status as CommunityPostRow['status']) ?? 'approved',
  };
}

const POSTS_KEY = ['community_posts'] as const;
const POST_COLUMNS =
  'id, author_id, is_official, author_name, author_avatar_url, title, text, image_url, media_urls, media_feed_urls, media_thumbnail_urls, media_poster_urls, media_widths, media_heights, tag, day_milestone, phase_milestone, likes_count, comments_count, saves_count, pinned, pinned_title, pinned_content, pinned_thumbnail_url, pinned_markets, pinned_title_us, pinned_content_us, pinned_thumbnail_url_us, pinned_title_malay, pinned_content_malay, pinned_thumbnail_url_malay, post_type, progress_snapshot, created_at, status, target_markets, title_us, text_us, title_malay, text_malay';

/** Vietnamese-friendly message for the shared anti-spam trigger (see
 * enforce_content_rate_limit in the community_moderation_and_notifications
 * migration) — both post and comment mutations map to this. */
export function friendlyCommunityError(e: unknown): string {
  const message = errorMessage(e);
  // Read the store directly: this runs from mutation handlers, not render.
  const language = useAppStore.getState().language;
  const key: TranslationKey =
    // Unique violation on content_reports_unique_reporter_item — one report
    // per person per item (migration 202609060900).
    message.includes('content_reports_unique_reporter_item') || message.includes('duplicate key') ? 'errAlreadyReported'
    : message.includes('rate_limited') ? 'errRateLimited'
    : message.includes('unsafe_community_content') ? 'errUnsafeContent'
    : message.includes('authentication_required') || message.includes('JWT') ? 'errSessionExpired'
    : message.includes('comment_text_required') ? 'errCommentTextRequired'
    : message.includes('comment_content_required') ? 'errCommentContentRequired'
    : message.includes('community_post_not_found') ? 'errPostUnavailable'
    : message.includes('invalid_parent_comment') || message.includes('comment_depth_exceeded') ? 'errParentUnavailable'
    : 'errGeneric';
  return translate(language, key);
}

export const DEFAULT_POSTS_PAGE_SIZE = 20;

/** `limit` grows via the feed's "Xem thêm" button rather than true cursor
 * pagination — keeps the cache a flat `CommunityPostRow[]` (queryKey still
 * prefix-matches POSTS_KEY for invalidation/optimistic updates elsewhere,
 * e.g. useTogglePostLike's setQueriesData) instead of switching to
 * useInfiniteQuery's paged shape, which would ripple through every mutation
 * that currently does a flat-array optimistic update.
 *
 * `live: false` is for Home, which only takes the official post out of it.
 * Live, every phone sitting on Home re-read the feed and its reactions each
 * time anybody in the community reacted to anything, and again on every
 * return to the app (1,439 requests in 66 hours, 2026-12-19). The Community
 * tab stays live and shares this cache, so opening it updates Home too. */
export function useCommunityPosts(limit: number = DEFAULT_POSTS_PAGE_SIZE, { live = true }: { live?: boolean } = {}) {
  const reactionRefetch = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();
  const channelId = useRef(`community_posts_${Math.random().toString(36).slice(2)}`);
  const market = useMarket();

  useEffect(() => {
    if (!live) return;
    const channel = supabase
      .channel(channelId.current)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_posts' }, () => {
        queryClient.invalidateQueries({ queryKey: POSTS_KEY });
      })
      // Reactions live in their own table; without this, another user's
      // react only reached this client via the likes_count bump on the
      // post row — and a reaction SWITCH (upsert like→heart) bumps nothing,
      // so counts sat stale until some unrelated refetch.
      // Debounced: this fires for EVERY reaction by every user on every post,
      // and each invalidation costs a feed query, a reactions aggregation and
      // an image prefetch. A burst now collapses into one refetch.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, () => {
        if (reactionRefetch.current) clearTimeout(reactionRefetch.current);
        reactionRefetch.current = setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: POSTS_KEY });
        }, 1500);
      })
      .subscribe();
    return () => {
      if (reactionRefetch.current) clearTimeout(reactionRefetch.current);
      supabase.removeChannel(channel);
    };
  }, [queryClient, live]);

  return useQuery({
    queryKey: [...POSTS_KEY, limit, market],
    staleTime: live ? 0 : ownDataStaleTime,
    // Growing the limit must keep the current feed visible while the next
    // batch arrives. Without this, every onEndReached swaps the list back to
    // the full-screen skeleton because the query key changed.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<CommunityPostRow[]> => {
      // Reads the `community_feed_ranked` view, not the table: it is
      // `community_posts` plus a `rank_score` column, so every column below
      // still resolves. The score is engagement over age — see the migration
      // 202612031200 for the formula and why it lives in Postgres.
      //
      // The formula is deliberately NOT in this file. The app ships without
      // expo-updates, so anything here needs a new binary in everyone's hands
      // before it takes effect; in the view, a change to the weights is live
      // the moment it is applied.
      //
      // `pinned` still wins outright. Staff pin a post to put it first, and a
      // score was never meant to overrule that.
      // `as 'community_posts'` is a cast, not a mistake. The view returns
      // every column of that table plus `rank_score`, so the row type is
      // right; what is wrong is `src/types/database.ts`, which predates the
      // view. Regenerating it does add the view — but it also surfaces four
      // pre-existing errors in useCalls.ts and useQuiz.ts, where the app code
      // drifted from columns added to `calls` months ago. Shipping a types
      // file that breaks the build in files this change never touched is the
      // worse trade, so the cast is contained here until that drift is fixed
      // on its own.
      const { data, error } = await supabase
        .from('community_feed_ranked' as 'community_posts')
        .select(POST_COLUMNS)
        // target_markets null = visible everywhere (every regular user
        // post, plus any official post staff didn't restrict); otherwise
        // only shown to markets it actually targets.
        .or(`target_markets.is.null,target_markets.cs.{${market}}`)
        .order('pinned', { ascending: false })
        .order('rank_score' as 'created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      const rows = data as RawPost[];
      const ids = rows.map((row) => row.id);
      const { data: reactions, error: reactionsError } = ids.length
        ? await supabase.from('post_likes').select('post_id, reaction').in('post_id', ids)
        : { data: [], error: null };
      if (reactionsError) throw reactionsError;
      const countsByPost = new Map<string, Record<PostReaction, number>>();
      for (const reaction of reactions ?? []) {
        const counts = countsByPost.get(reaction.post_id) ?? emptyReactionCounts();
        const key = reaction.reaction as PostReaction;
        if (key in counts) counts[key] += 1;
        countsByPost.set(reaction.post_id, counts);
      }
      const posts = rows.map((row) => mapPost(row, market, countsByPost.get(row.id)));
      // Fire-and-forget: warm expo-image's disk cache with the top posts'
      // display media so a freshly-pushed post (this refetch usually runs
      // off a realtime insert) shows its image near-instantly instead of
      // the author seeing it (local cache) while everyone else stares at a
      // blank tile mid-download.
      const prefetchUrls = posts
        .slice(0, 5)
        .map((post) => post.mediaPosterUrls[0] || post.mediaFeedUrls[0])
        // Legacy video posts have no poster, so the fallback URL IS the
        // video file — prefetching that would pull whole videos into the
        // image disk cache on every feed refetch.
        .filter((url): url is string => !!url && !isVideoUri(url));
      if (prefetchUrls.length) void ExpoImage.prefetch(Array.from(new Set(prefetchUrls)), { cachePolicy: 'disk' }).catch(() => {});
      return posts;
    },
  });
}

/** A profile's own posts, queried by author instead of filtered out of the
 * global feed. The profile screen used to take `useCommunityPosts(100)` and
 * filter it, so once the community passed 100 posts a member's own posts
 * quietly disappeared from their profile while the header count above still
 * showed the true total. `official` lists TheraHOME's posts the same way. */
export function useAuthorPosts(userId: string | undefined, official = false) {
  const market = useMarket();
  return useQuery({
    queryKey: ['community_author_posts', official ? 'official' : userId, market],
    enabled: official || !!userId,
    queryFn: async (): Promise<CommunityPostRow[]> => {
      let query = supabase
        .from('community_posts')
        .select(POST_COLUMNS)
        .or(`target_markets.is.null,target_markets.cs.{${market}}`)
        .order('created_at', { ascending: false })
        .limit(200);
      query = official ? query.eq('is_official', true) : query.eq('author_id', userId!);
      const { data, error } = await query;
      if (error) throw error;
      return (data as RawPost[]).map((row) => mapPost(row, market));
    },
  });
}

/** The posts a user saved, resolved by id rather than intersected with the
 * feed's newest page — a saved post older than that page used to vanish. */
export function useSavedPosts(userId: string | undefined) {
  const market = useMarket();
  return useQuery({
    queryKey: ['community_saved_posts', userId, market],
    enabled: !!userId,
    queryFn: async (): Promise<CommunityPostRow[]> => {
      const { data: saves, error: savesError } = await supabase
        .from('post_saves')
        .select('post_id')
        .eq('user_id', userId!);
      if (savesError) throw savesError;
      const ids = (saves ?? []).map((s) => s.post_id);
      if (!ids.length) return [];
      const { data, error } = await supabase
        .from('community_posts')
        .select(POST_COLUMNS)
        .in('id', ids)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as RawPost[]).map((row) => mapPost(row, market));
    },
  });
}

/** Fetches one post directly by id — used by post detail so a deep link
 * (notification tap, "view post" from a report, etc.) still resolves even
 * when that post has scrolled past the feed's paginated `limit`. Subscribes
 * to THIS post's row and its reactions so an open detail screen tracks
 * other users' reacts live — the feed-level subscription only invalidates
 * POSTS_KEY, which this per-post query key doesn't match. */
export function usePost(postId: string | undefined) {
  const queryClient = useQueryClient();
  const channelId = useRef(`community_post_${Math.random().toString(36).slice(2)}`);
  const market = useMarket();

  useEffect(() => {
    if (!postId) return;
    const channel = supabase
      .channel(`${channelId.current}_${postId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_posts', filter: `id=eq.${postId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['community_post', postId] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes', filter: `post_id=eq.${postId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['community_post', postId] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [postId, queryClient]);

  return useQuery({
    queryKey: ['community_post', postId, market],
    queryFn: async (): Promise<CommunityPostRow | null> => {
      const { data, error } = await supabase.from('community_posts').select(POST_COLUMNS).eq('id', postId!).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const { data: reactions, error: reactionsError } = await supabase
        .from('post_likes')
        .select('reaction')
        .eq('post_id', postId!);
      if (reactionsError) throw reactionsError;
      const counts = emptyReactionCounts();
      for (const reaction of reactions ?? []) {
        const key = reaction.reaction as PostReaction;
        if (key in counts) counts[key] += 1;
      }
      return mapPost(data as RawPost, market, counts);
    },
    enabled: !!postId,
  });
}


export function useMyPostReactions(userId: string | undefined) {
  return useQuery({
    queryKey: ['post_reactions', userId],
    queryFn: async (): Promise<Map<string, PostReaction>> => {
      const { data, error } = await supabase.from('post_likes').select('post_id, reaction').eq('user_id', userId!);
      if (error) throw error;
      return new Map(data.map((row) => [row.post_id, row.reaction as PostReaction]));
    },
    enabled: !!userId,
  });
}

export function useSetPostReaction(userId: string | undefined) {
  const queryClient = useQueryClient();
  const reactionsKey = ['post_reactions', userId] as const;
  const queues = useRef(new Map<string, Promise<unknown>>());
  return useMutation({
    mutationFn: async (vars: { postId: string; current: PostReaction | null; reaction: PostReaction | null }) => {
      if (!userId) throw new Error('authentication_required');
      const preceding = queues.current.get(vars.postId) ?? Promise.resolve();
      const task = preceding.catch(() => undefined).then(async () => {
        if (!vars.reaction) {
          const { error } = await supabase.from('post_likes').delete().eq('post_id', vars.postId).eq('user_id', userId);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('post_likes').upsert(
            { post_id: vars.postId, user_id: userId, reaction: vars.reaction },
            { onConflict: 'post_id,user_id' },
          );
          if (error) throw error;
        }
      });
      queues.current.set(vars.postId, task);
      try {
        await task;
      } finally {
        if (queues.current.get(vars.postId) === task) queues.current.delete(vars.postId);
      }
      if (!vars.current && vars.reaction) {
        void supabase.functions.invoke('dispatch-push', {
          body: { mode: 'social', event: 'reaction', postId: vars.postId },
        }).then(({ error }) => {
        if (error && __DEV__) console.warn('dispatch-push failed:', error);
      });
      }
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: reactionsKey });
      const previous = queryClient.getQueryData<Map<string, PostReaction>>(reactionsKey);
      const next = new Map(previous);
      if (vars.reaction) next.set(vars.postId, vars.reaction);
      else next.delete(vars.postId);
      queryClient.setQueryData(reactionsKey, next);
      const previousPosts = queryClient.getQueriesData<CommunityPostRow[]>({ queryKey: POSTS_KEY });
      // Detail key is ['community_post', id, market] — prefix-match so the
      // rollback actually finds it (exact-key lookup always missed).
      const previousDetail = queryClient.getQueriesData<CommunityPostRow | null>({ queryKey: ['community_post', vars.postId] });
      const patchPost = (post: CommunityPostRow): CommunityPostRow => {
        if (post.id !== vars.postId) return post;
        const counts = { ...post.reactionCounts };
        if (vars.current) counts[vars.current] = Math.max(0, counts[vars.current] - 1);
        if (vars.reaction) counts[vars.reaction] += 1;
        return { ...post, likesCount: Math.max(0, post.likesCount + (vars.current ? -1 : 0) + (vars.reaction ? 1 : 0)), reactionCounts: counts };
      };
      queryClient.setQueriesData<CommunityPostRow[]>({ queryKey: POSTS_KEY }, (posts) => posts?.map(patchPost));
      queryClient.setQueriesData<CommunityPostRow | null>({ queryKey: ['community_post', vars.postId] }, (post) => post ? patchPost(post) : post);
      return { previous, previousPosts, previousDetail };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(reactionsKey, context.previous);
      context?.previousPosts.forEach(([key, data]) => queryClient.setQueryData(key, data));
      context?.previousDetail.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: reactionsKey });
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
    },
  });
}

export function useMyPostSaves(userId: string | undefined) {
  return useQuery({
    queryKey: ['post_saves', userId],
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from('post_saves').select('post_id');
      if (error) throw error;
      return new Set(data.map((r) => r.post_id));
    },
    enabled: !!userId,
  });
}


export function useTogglePostSave(userId: string | undefined) {
  const queryClient = useQueryClient();
  const savesKey = ['post_saves', userId] as const;

  return useMutation({
    mutationFn: async (vars: { postId: string; saved: boolean }) => {
      if (vars.saved) {
        const { error } = await supabase
          .from('post_saves')
          .delete()
          .eq('post_id', vars.postId)
          .eq('user_id', userId!);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('post_saves').insert({ post_id: vars.postId, user_id: userId! });
        if (error) throw error;
      }
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: savesKey });
      const previous = queryClient.getQueryData<Set<string>>(savesKey);
      const next = new Set(previous);
      if (vars.saved) next.delete(vars.postId);
      else next.add(vars.postId);
      queryClient.setQueryData(savesKey, next);
      // setQueriesData (not setQueryData) so this reaches whatever
      // [...POSTS_KEY, limit] page is actually mounted — see
      // useCommunityPosts' DEFAULT_POSTS_PAGE_SIZE comment.
      queryClient.setQueriesData<CommunityPostRow[]>({ queryKey: POSTS_KEY }, (posts) =>
        posts?.map((p) => (p.id === vars.postId ? { ...p, savesCount: Math.max(0, p.savesCount + (vars.saved ? -1 : 1)) } : p)),
      );
      queryClient.setQueriesData<CommunityPostRow | null>({ queryKey: ['community_post', vars.postId] }, (post) =>
        post ? { ...post, savesCount: Math.max(0, post.savesCount + (vars.saved ? -1 : 1)) } : post,
      );
      return { previous };
    },
    onError: (_err, vars, context) => {
      if (context?.previous) queryClient.setQueryData(savesKey, context.previous);
      // onMutate also bumped savesCount on the feed and the detail row; undo
      // both, otherwise a failed save leaves the count permanently high.
      queryClient.setQueriesData<CommunityPostRow[]>({ queryKey: POSTS_KEY }, (posts) =>
        posts?.map((p) => (p.id === vars.postId ? { ...p, savesCount: Math.max(0, p.savesCount + (vars.saved ? 1 : -1)) } : p)),
      );
      queryClient.setQueriesData<CommunityPostRow | null>({ queryKey: ['community_post', vars.postId] }, (post) =>
        post ? { ...post, savesCount: Math.max(0, post.savesCount + (vars.saved ? 1 : -1)) } : post,
      );
    },
    onSettled: (_data, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: savesKey });
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
      queryClient.invalidateQueries({ queryKey: ['community_post', vars.postId] });
    },
  });
}

export function useDeletePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (postId: string) => {
      const { error } = await supabase.from('community_posts').delete().eq('id', postId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
    },
  });
}

export function useUpdatePost(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { postId: string; text: string }) => {
      if (!userId) throw new Error('authentication_required');
      const { error } = await supabase
        .from('community_posts')
        .update({ text: vars.text })
        .eq('id', vars.postId)
        .eq('author_id', userId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
      queryClient.invalidateQueries({ queryKey: ['community_post', vars.postId] });
    },
  });
}

export interface PostMediaItem {
  uri: string;
  mimeType?: string | null;
  width?: number;
  height?: number;
}

export interface CreatePostVars {
  text: string;
  media?: PostMediaItem[];
  dayMilestone?: number | null;
  phaseMilestone?: string | null;
  postType?: PostType;
  progressSnapshot?: ProgressSnapshot | null;
}

export function useCreatePost(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: CreatePostVars) => {
      const items = vars.media ?? [];
      const uploadedMedia = items.length
        ? await Promise.all(items.map((item) => uploadCommunityImage(userId!, item.uri, item.mimeType, item.width, item.height)))
        : [];
      const mediaUrls = uploadedMedia.map((media) => media.originalUrl);
      const { error } = await supabase.from('community_posts').insert({
        author_id: userId!,
        text: vars.text,
        image_url: mediaUrls[0] ?? null,
        media_urls: mediaUrls,
        media_feed_urls: uploadedMedia.map((media) => media.feedUrl),
        media_thumbnail_urls: uploadedMedia.map((media) => media.thumbnailUrl),
        media_poster_urls: uploadedMedia.map((media) => media.posterUrl ?? ''),
        media_widths: uploadedMedia.map((media) => media.width ?? 0),
        media_heights: uploadedMedia.map((media) => media.height ?? 0),
        tag: 'story',
        day_milestone: vars.dayMilestone ?? null,
        phase_milestone: vars.phaseMilestone ?? null,
        post_type: vars.postType ?? 'text',
        progress_snapshot: vars.progressSnapshot ? JSON.parse(JSON.stringify(vars.progressSnapshot)) : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
    },
  });
}

/** Despite the name (kept for existing callers), this also uploads videos —
 * `mimeType`/extension decide the storage content-type (see uploadChatAttachment,
 * the same pattern used for chat attachments). Render side detects video by
 * file extension too (see CommunityPostImage), so no separate DB column is
 * needed to tell image and video posts apart. */
export interface UploadedCommunityMedia {
  originalUrl: string;
  feedUrl: string;
  thumbnailUrl: string;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
}

async function uploadCommunityFile(userId: string, uri: string, suffix: string, contentType: string): Promise<string> {
  const extension = contentType === 'image/jpeg' ? 'jpg' : contentType === 'image/webp' ? 'webp' : contentType === 'image/png' ? 'png' : uri.split('.').pop()?.split('?')[0]?.toLowerCase() ?? 'bin';
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${suffix}.${extension}`;
  const response = await fetch(uri);
  const bytes = await response.arrayBuffer();
  const { error } = await supabase.storage.from('community-images').upload(path, bytes, { contentType, cacheControl: '31536000' });
  if (error) throw error;
  return supabase.storage.from('community-images').getPublicUrl(path).data.publicUrl;
}

export async function uploadCommunityImage(userId: string, localUri: string, mimeType?: string | null, width?: number, height?: number): Promise<UploadedCommunityMedia> {
  const isVideo = mimeType?.startsWith('video/') ?? false;
  if (isVideo) {
    const videoType = mimeType ?? 'video/mp4';
    const originalUrl = await uploadCommunityFile(userId, localUri, 'original', videoType);
    let posterUrl: string | null = null;
    try {
      const poster = await VideoThumbnails.getThumbnailAsync(localUri, { time: 500, quality: 0.72 });
      const optimizedPoster = await manipulateAsync(poster.uri, [{ resize: { width: 720 } }], { compress: 0.75, format: SaveFormat.JPEG });
      posterUrl = await uploadCommunityFile(userId, optimizedPoster.uri, 'poster', 'image/jpeg');
    } catch {
      // A video remains usable even when the device codec cannot extract a frame.
    }
    return { originalUrl, feedUrl: originalUrl, thumbnailUrl: posterUrl ?? originalUrl, posterUrl, width: width ?? null, height: height ?? null };
  }

  const sourceWidth = width ?? 1440;
  const sourceHeight = height ?? 1440;
  const resizeFor = (maxDimension: number) => sourceWidth >= sourceHeight
    ? { width: Math.min(sourceWidth, maxDimension) }
    : { height: Math.min(sourceHeight, maxDimension) };
  const [original, feed, thumbnail] = await Promise.all([
    manipulateAsync(localUri, [{ resize: resizeFor(2048) }], { compress: 0.88, format: SaveFormat.JPEG }),
    manipulateAsync(localUri, [{ resize: resizeFor(1280) }], { compress: 0.8, format: SaveFormat.JPEG }),
    manipulateAsync(localUri, [{ resize: resizeFor(480) }], { compress: 0.72, format: SaveFormat.JPEG }),
  ]);
  const [originalUrl, feedUrl, thumbnailUrl] = await Promise.all([
    uploadCommunityFile(userId, original.uri, 'original', 'image/jpeg'),
    uploadCommunityFile(userId, feed.uri, 'feed', 'image/jpeg'),
    uploadCommunityFile(userId, thumbnail.uri, 'thumb', 'image/jpeg'),
  ]);
  return { originalUrl, feedUrl, thumbnailUrl, posterUrl: null, width: width ?? null, height: height ?? null };
}

// ---- Comments (nested replies) ----

export interface CommentReplyRow {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  text: string;
  imageUrl: string | null;
  createdAt: string;
  likesCount: number;
  reactionCounts: Record<PostReaction, number>;
  replies: CommentReplyRow[];
  parentCommentId: string | null;
}

export type CommentRow = CommentReplyRow;

interface RawComment {
  id: string;
  author_id: string;
  parent_comment_id: string | null;
  author_name: string | null;
  author_avatar_url: string | null;
  text: string;
  image_url: string | null;
  likes_count: number;
  created_at: string;
}

function mapComment(r: RawComment, reactionCounts = emptyReactionCounts()): CommentReplyRow {
  return {
    id: r.id,
    authorId: r.author_id,
    authorName: r.author_name ?? translate(useAppStore.getState().language, 'anonymous'),
    authorAvatarUrl: r.author_avatar_url,
    text: r.text,
    imageUrl: r.image_url,
    createdAt: r.created_at,
    likesCount: r.likes_count,
    reactionCounts,
    replies: [],
    parentCommentId: r.parent_comment_id,
  };
}

export const DEFAULT_COMMENTS_PAGE_SIZE = 30;

/** Same growing-limit approach as useCommunityPosts — see its comment. */
export function usePostComments(postId: string | undefined, limit: number = DEFAULT_COMMENTS_PAGE_SIZE) {
  const queryClient = useQueryClient();
  const key = ['post_comments', postId] as const;
  const channelId = useRef(`post_comments_${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    if (!postId) return;
    const channel = supabase
      .channel(`${channelId.current}_${postId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'post_comments', filter: `post_id=eq.${postId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: key });
        },
      )
      // comment_likes only carries comment_id, so no per-post realtime
      // filter is possible — listen unfiltered (low volume) and refresh
      // this post's comment list, which re-aggregates reaction counts.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comment_likes' }, () => {
        queryClient.invalidateQueries({ queryKey: key });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // Not `key`: it is a fresh array every render, and resubscribing to
    // Realtime on every render is the opposite of what this effect is for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, queryClient]);

  return useQuery({
    queryKey: [...key, limit],
    // Growing the limit must not blank the screen: without this the key change
    // put the query back into `isPending` and the whole detail view was
    // replaced by a spinner, losing scroll position.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<{ comments: CommentRow[]; hasMore: boolean }> => {
      // Newest-first with one extra row, then flipped for display. Fetching
      // the OLDEST `limit` meant that on a post with more comments than the
      // page size a user's own new comment was outside the window — they
      // posted and nothing appeared. The extra row is what tells us whether
      // "xem thêm" should show at all; comparing root count against the row
      // limit hid the button whenever the page contained replies.
      const { data, error } = await supabase
        .from('post_comments')
        .select('id, author_id, parent_comment_id, author_name, author_avatar_url, text, image_url, likes_count, created_at')
        .eq('post_id', postId!)
        .order('created_at', { ascending: false })
        .limit(limit + 1);
      if (error) throw error;
      const fetched = data as RawComment[];
      const hasMore = fetched.length > limit;
      const rows = fetched.slice(0, limit).reverse();
      const commentIds = rows.map((row) => row.id);
      const countsByComment = new Map<string, Record<PostReaction, number>>();
      if (commentIds.length) {
        const { data: reactions, error: reactionsError } = await supabase
          .from('comment_likes')
          .select('comment_id, reaction')
          .in('comment_id', commentIds);
        if (reactionsError) throw reactionsError;
        for (const item of reactions ?? []) {
          const key = item.reaction as PostReaction;
          if (!(key in emptyReactionCounts())) continue;
          const counts = countsByComment.get(item.comment_id) ?? emptyReactionCounts();
          counts[key] += 1;
          countsByComment.set(item.comment_id, counts);
        }
      }
      const commentsById = new Map<string, CommentReplyRow>();
      for (const r of rows) {
        commentsById.set(r.id, mapComment(r, countsByComment.get(r.id)));
      }
      const roots: CommentRow[] = [];
      for (const r of rows) {
        const comment = commentsById.get(r.id)!;
        const parent = r.parent_comment_id ? commentsById.get(r.parent_comment_id) : undefined;
        if (parent && parent.id !== comment.id) parent.replies.push(comment);
        else roots.push(comment);
      }
      return { comments: roots, hasMore };
    },
    enabled: !!postId,
  });
}

export function useAddComment(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { postId: string; text: string; parentCommentId?: string; imageUri?: string | null; imageMimeType?: string | null }) => {
      if (!userId) throw new Error('authentication_required');
      const uploadedImage = vars.imageUri ? await uploadCommunityImage(userId, vars.imageUri, vars.imageMimeType) : null;
      const imageUrl = uploadedImage?.feedUrl ?? null;
      const { data, error } = await supabase.rpc('create_community_comment', {
        p_post_id: vars.postId,
        p_text: vars.text,
        p_parent_comment_id: vars.parentCommentId ?? undefined,
        p_image_url: imageUrl ?? undefined,
      });
      if (error) throw error;
      void supabase.functions.invoke('dispatch-push', {
        body: {
          mode: 'social',
          event: vars.parentCommentId ? 'reply' : 'comment',
          postId: vars.postId,
          commentId: data,
          parentCommentId: vars.parentCommentId,
          preview: vars.text,
        },
      }).then(({ error }) => {
        if (error && __DEV__) console.warn('dispatch-push failed:', error);
      });
      return data;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['post_comments', vars.postId] });
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
    },
  });
}

/** Current user's selected reaction for both root comments and replies. */
export function useMyCommentReactions(userId: string | undefined) {
  return useQuery({
    queryKey: ['comment_reactions', userId],
    queryFn: async (): Promise<Map<string, PostReaction>> => {
      const { data, error } = await supabase.from('comment_likes').select('comment_id, reaction').eq('user_id', userId!);
      if (error) throw error;
      return new Map(data.map((row) => [row.comment_id, row.reaction as PostReaction]));
    },
    enabled: !!userId,
  });
}

function patchCommentTree(comments: CommentRow[] | undefined, commentId: string, patch: (comment: CommentRow) => CommentRow): CommentRow[] | undefined {
  return comments?.map((comment) => ({
    ...comment,
    ...(comment.id === commentId ? patch(comment) : {}),
    replies: patchCommentTree(comment.replies, commentId, patch) ?? [],
  }));
}

/**
 * One optimistic mutation for comments and replies. Requests for the same
 * comment are serialized, so a quick ❤️ → 💪 sequence always reaches the
 * database in the same order the user chose it.
 */
export function useSetCommentReaction(userId: string | undefined) {
  const queryClient = useQueryClient();
  const reactionsKey = ['comment_reactions', userId] as const;
  const queues = useRef(new Map<string, Promise<unknown>>());
  return useMutation({
    mutationFn: async (vars: { commentId: string; postId: string; current: PostReaction | null; reaction: PostReaction | null }) => {
      if (!userId) throw new Error('authentication_required');
      const preceding = queues.current.get(vars.commentId) ?? Promise.resolve();
      const task = preceding.catch(() => undefined).then(async () => {
        if (!vars.reaction) {
          const { error } = await supabase.from('comment_likes').delete().eq('comment_id', vars.commentId).eq('user_id', userId);
          if (error) throw error;
          return;
        }
        const { error } = await supabase.from('comment_likes').upsert(
          { comment_id: vars.commentId, user_id: userId, reaction: vars.reaction },
          { onConflict: 'comment_id,user_id' },
        );
        if (error) throw error;
      });
      queues.current.set(vars.commentId, task);
      try {
        await task;
      } finally {
        if (queues.current.get(vars.commentId) === task) queues.current.delete(vars.commentId);
      }
      // The database trigger writes the durable Notification Center record.
      // A push is sent only for the first reaction, never for reaction swaps.
      if (!vars.current && vars.reaction) {
        void supabase.functions.invoke('dispatch-push', {
          body: { mode: 'social', event: 'reaction', targetType: 'comment', postId: vars.postId, commentId: vars.commentId },
        }).then(({ error }) => {
        if (error && __DEV__) console.warn('dispatch-push failed:', error);
      });
      }
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: reactionsKey });
      const previous = queryClient.getQueryData<Map<string, PostReaction>>(reactionsKey);
      const next = new Map(previous);
      if (vars.reaction) next.set(vars.commentId, vars.reaction);
      else next.delete(vars.commentId);
      queryClient.setQueryData(reactionsKey, next);
      const previousComments = queryClient.getQueriesData<CommentRow[]>({ queryKey: ['post_comments', vars.postId] });
      const countDelta = (vars.reaction ? 1 : 0) - (vars.current ? 1 : 0);
      const patch = (comment: CommentRow): CommentRow => {
        const counts = { ...comment.reactionCounts };
        if (vars.current) counts[vars.current] = Math.max(0, counts[vars.current] - 1);
        if (vars.reaction) counts[vars.reaction] += 1;
        return { ...comment, likesCount: Math.max(0, comment.likesCount + countDelta), reactionCounts: counts };
      };
      queryClient.setQueriesData<CommentRow[]>({ queryKey: ['post_comments', vars.postId] }, (comments) => patchCommentTree(comments, vars.commentId, patch));
      return { previous, previousComments };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(reactionsKey, context.previous);
      context?.previousComments.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: (_data, _error, vars) => {
      queryClient.invalidateQueries({ queryKey: reactionsKey });
      queryClient.invalidateQueries({ queryKey: ['post_comments', vars.postId] });
    },
  });
}

export function useUpdateComment(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { commentId: string; postId: string; text: string }) => {
      if (!userId) throw new Error('authentication_required');
      const { error } = await supabase
        .from('post_comments')
        .update({ text: vars.text })
        .eq('id', vars.commentId)
        .eq('author_id', userId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => queryClient.invalidateQueries({ queryKey: ['post_comments', vars.postId] }),
  });
}

export function useDeleteComment(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { commentId: string; postId: string }) => {
      if (!userId) throw new Error('authentication_required');
      const { error } = await supabase
        .from('post_comments')
        .delete()
        .eq('id', vars.commentId)
        .eq('author_id', userId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['post_comments', vars.postId] });
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
    },
  });
}

// ---- Reports (content_reports — shared by posts and comments) ----

export type ReportReason = 'spam' | 'inappropriate' | 'harassment' | 'other';

export function useReportContent(userId: string | undefined) {
  return useMutation({
    mutationFn: async (vars: { contentType: 'post' | 'comment'; contentId: string; reason: ReportReason }) => {
      const { error } = await supabase.from('content_reports').insert({
        content_type: vars.contentType,
        content_id: vars.contentId,
        reason: vars.reason,
        reporter_id: userId!,
      });
      if (error) throw error;
    },
  });
}

// CSKH's mobile "Cộng đồng" tab (see app/(staff)/community.tsx) — a Reports
// queue, not full moderation. content_reports RLS grants cskh SELECT +
// UPDATE (resolve/dismiss), but hide/delete on community_posts/post_comments
// and locking a user are admin-only, so those actions aren't offered here.
// Mirrors WEB's fetchContentReports/resolveContentReport (TheraHOME WEB's
// src/lib/db.ts) — same shape, ported for React Query instead of a plain
// async function.
export interface ContentReportRow {
  id: string;
  contentType: 'post' | 'comment';
  contentId: string;
  reason: ReportReason;
  note: string | null;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
  contentText: string | null;
  contentAuthorName: string | null;
  postId: string | null;
}

export function useContentReports() {
  return useQuery({
    queryKey: ['content_reports'],
    queryFn: async (): Promise<ContentReportRow[]> => {
      const { data: reports, error } = await supabase
        .from('content_reports')
        .select('id, content_type, content_id, reason, note, status, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;

      const postIds = (reports ?? []).filter((r) => r.content_type === 'post').map((r) => r.content_id);
      const commentIds = (reports ?? []).filter((r) => r.content_type === 'comment').map((r) => r.content_id);

      const [{ data: posts, error: postErr }, { data: comments, error: commentErr }] = await Promise.all([
        postIds.length ? supabase.from('community_posts').select('id, text, author_name').in('id', postIds) : Promise.resolve({ data: [], error: null }),
        commentIds.length ? supabase.from('post_comments').select('id, text, author_name, post_id').in('id', commentIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (postErr) throw postErr;
      if (commentErr) throw commentErr;

      const postById = new Map((posts ?? []).map((p) => [p.id, p]));
      const commentById = new Map((comments ?? []).map((c) => [c.id, c]));

      return (reports ?? []).map((r): ContentReportRow => {
        if (r.content_type === 'post') {
          const p = postById.get(r.content_id);
          return {
            id: r.id,
            contentType: 'post',
            contentId: r.content_id,
            reason: r.reason as ReportReason,
            note: r.note,
            status: r.status as ContentReportRow['status'],
            createdAt: r.created_at,
            contentText: p?.text ?? null,
            contentAuthorName: p?.author_name ?? null,
            postId: p?.id ?? null,
          };
        }
        const c = commentById.get(r.content_id);
        return {
          id: r.id,
          contentType: 'comment',
          contentId: r.content_id,
          reason: r.reason as ReportReason,
          note: r.note,
          status: r.status as ContentReportRow['status'],
          createdAt: r.created_at,
          contentText: c?.text ?? null,
          contentAuthorName: c?.author_name ?? null,
          postId: c?.post_id ?? null,
        };
      });
    },
  });
}

export function useResolveContentReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: string; status: 'resolved' | 'dismissed' }) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase
        .from('content_reports')
        .update({ status: vars.status, resolved_by: user?.id ?? null, resolved_at: new Date().toISOString() })
        .eq('id', vars.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['content_reports'] }),
  });
}

export function useHiddenCommunityPosts(userId: string | undefined) {
  return useQuery({
    queryKey: ['hidden_community_posts', userId],
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from('hidden_community_posts').select('post_id').eq('user_id', userId!);
      if (error) throw error;
      return new Set(data.map((row) => row.post_id));
    },
    enabled: !!userId,
  });
}

export function useHideCommunityPost(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (postId: string) => {
      const { error } = await supabase.from('hidden_community_posts').insert({ user_id: userId!, post_id: postId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['hidden_community_posts', userId] }),
  });
}

export function useHiddenCommunityComments(userId: string | undefined) {
  return useQuery({
    queryKey: ['hidden_community_comments', userId],
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from('hidden_community_comments').select('comment_id').eq('user_id', userId!);
      if (error) throw error;
      return new Set(data.map((row) => row.comment_id));
    },
    enabled: !!userId,
  });
}

export function useHideCommunityComment(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (commentId: string) => {
      if (!userId) throw new Error('authentication_required');
      const { error } = await supabase.from('hidden_community_comments').insert({ user_id: userId, comment_id: commentId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['hidden_community_comments', userId] }),
  });
}

export function useBlockedCommunityUsers(userId: string | undefined) {
  return useQuery({
    queryKey: ['blocked_community_users', userId],
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from('blocked_community_users').select('blocked_id').eq('blocker_id', userId!);
      if (error) throw error;
      return new Set(data.map((row) => row.blocked_id));
    },
    enabled: !!userId,
  });
}

export function useBlockCommunityUser(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (blockedId: string) => {
      const { error } = await supabase.from('blocked_community_users').insert({ blocker_id: userId!, blocked_id: blockedId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['blocked_community_users', userId] }),
  });
}

export interface CommunityProfileRow {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  currentStreak: number;
  completedPrograms: number;
  postsCount: number;
  completedDays: number;
}

export type CheckInMood = 'easy' | 'normal' | 'hard';

export interface CommunityHighlightRow {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  currentStreak: number;
  completedDays: number;
  /** Days the calendar opened and they did not do. 0 is the thing worth
   * honouring — "không bỏ ngày nào". */
  missedDays: number;
  checkedInToday: boolean;
  todayMood: CheckInMood | null;
}

export interface DailyCheckIn {
  checkInDate: string;
  mood: CheckInMood;
  dayNumber: number | null;
  shared: boolean;
  postId: string | null;
}

/** Today's state AND the roadmap's own day count, whether or not a check-in
 * exists yet — one source of truth for the sheet's progress line and for the
 * post the write generates. */
export interface CheckInToday {
  checkedIn: boolean;
  dayNumber: number | null;
  checkIn: DailyCheckIn | null;
}

const CHECK_IN_KEY = ['check_in_today'] as const;

/** Today's own check-in. The LOCAL day is resolved by the server (the write
 * uses the same Asia/Ho_Chi_Minh calendar), so the client never does that
 * date arithmetic — a phone on UTC would roll over at 07:00. */
export function useMyCheckInToday(userId: string | undefined) {
  return useQuery({
    queryKey: CHECK_IN_KEY,
    queryFn: async (): Promise<CheckInToday> => {
      const { data, error } = await supabase.rpc('get_my_check_in_today');
      if (error) throw error;
      const row = data?.[0];
      if (!row) return { checkedIn: false, dayNumber: null, checkIn: null };
      return {
        checkedIn: row.checked_in,
        dayNumber: row.day_number,
        checkIn: row.checked_in
          ? {
              checkInDate: row.check_in_date,
              mood: (row.mood as CheckInMood | null) ?? 'normal',
              dayNumber: row.day_number,
              shared: row.shared,
              postId: row.post_id,
            }
          : null,
      };
    },
    enabled: !!userId,
  });
}

/** "Điểm danh hôm nay". The RPC owns the feed post too, so sharing (or
 * un-sharing) is one call, not a check-in plus a post the client has to
 * keep in step with it. */
export function useSubmitCheckIn(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { mood: CheckInMood; share: boolean }): Promise<DailyCheckIn | null> => {
      const { data, error } = await supabase.rpc('submit_daily_check_in', {
        p_mood: vars.mood,
        p_share: vars.share,
      });
      if (error) throw error;
      const row = data?.[0];
      return row
        ? {
            checkInDate: row.check_in_date,
            mood: row.mood as CheckInMood,
            dayNumber: row.day_number,
            shared: row.shared,
            postId: row.post_id,
          }
        : null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHECK_IN_KEY });
      queryClient.invalidateQueries({ queryKey: ['community_highlights'] });
      queryClient.invalidateQueries({ queryKey: POSTS_KEY });
      if (userId) queryClient.invalidateQueries({ queryKey: ['community_profile', userId] });
    },
  });
}

/**
 * The members for the feed's avatar strip: whoever has actually trained the
 * most, with a photo to show for it.
 *
 * This has to be an RPC. `profiles` RLS returns only your own row — there is
 * deliberately no public user directory — so no client can rank members for
 * itself. `get_community_highlights` is read-only and SECURITY DEFINER, the
 * same exception `get_community_profile` already is, and projects only what
 * the community already shows about anyone who posts (owner, 2026-10-26).
 *
 * Cached for half an hour: the ranking moves once a day at most, and the
 * strip is the first thing drawn on the screen.
 */
export function useCommunityHighlights(userId: string | undefined, limit = 20) {
  return useQuery({
    queryKey: ['community_highlights', limit],
    queryFn: async (): Promise<CommunityHighlightRow[]> => {
      const { data, error } = await supabase.rpc('get_community_highlights', { p_limit: limit });
      if (error) throw error;
      return (data ?? []).map((row) => ({
        userId: row.user_id,
        fullName: row.full_name,
        avatarUrl: row.avatar_url,
        currentStreak: row.current_streak,
        completedDays: row.completed_days,
        missedDays: row.missed_days,
        checkedInToday: row.checked_in_today,
        todayMood: (row.today_mood as CheckInMood | null) ?? null,
      }));
    },
    enabled: !!userId,
    staleTime: 30 * 60 * 1000,
  });
}

export function useCommunityProfile(profileUserId: string | undefined) {
  return useQuery({
    queryKey: ['community_profile', profileUserId],
    queryFn: async (): Promise<CommunityProfileRow | null> => {
      const { data, error } = await supabase.rpc('get_community_profile', { p_user_id: profileUserId! });
      if (error) throw error;
      const row = data[0];
      return row ? {
        userId: row.user_id,
        fullName: row.full_name,
        avatarUrl: row.avatar_url,
        currentStreak: row.current_streak,
        completedPrograms: row.completed_programs,
        postsCount: row.posts_count,
        completedDays: row.completed_days,
      } : null;
    },
    enabled: !!profileUserId,
  });
}
