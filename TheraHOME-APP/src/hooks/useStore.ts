// Real market-specific catalog plus the in-app order-request flow. Orders do
// not open Shopify and do not collect payment: place-app-order validates the
// server catalog price, applies that item's Admin-managed member discount,
// and writes a durable
// order message into the customer's human-support thread for CSKH to confirm.
import { Image } from 'expo-image';
import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { ThemeColors } from '@/theme/colors';
import { useMarket, type StoreMarket } from '@/hooks/useMarket';
import { useActivatedPrograms, useProducts } from '@/hooks/usePrograms';
import { useProfile } from '@/hooks/useProfile';
import { useSession } from '@/hooks/useSession';
import { invokeFunction } from '@/lib/invokeFunction';
import { rejectionReason, type VoucherRejection } from '@/lib/vouchers';

// Kept as re-exports so older imports keep resolving; the market decision
// itself lives in useMarket.ts.
export { marketForLanguage, type StoreMarket } from '@/hooks/useMarket';

export interface StoreItemRow {
  id: string;
  name: string;
  description: string;
  priceText: string;
  discountPercent: number;
  accent: keyof ThemeColors;
  externalLink: string | null;
  previewVideoUrl: string | null;
  imageUrl: string | null;
  /** The `store_items` row this is sold as. The row's own id for every
   * catalog item; for a campaign's item (below) the catalog item it is a
   * campaign version of — what place-app-order is sent. */
  baseItemId: string;
  /** Set only on a campaign's own item: the campaign that prices it. */
  campaignId: string | null;
  /** That campaign's price, in whole units of the market's currency, or
   * null. Display only — see `itemPrice` in storePricing. */
  salePrice: number | null;
  /** That campaign's name ("Quà Tết"). */
  saleLabel: string | null;
  /** What a customer who has not activated a device pays, in whole units,
   * or null for "the same as members" — the catalog row's
   * `non_member_price`, or, on a campaign's own item, the campaign entry's.
   * Display only, like `salePrice`. */
  nonMemberPrice: number | null;
}

/** The id a campaign's own item goes by in the store, the cart and the
 * popup — never a `store_items` id, so it cannot be confused with the
 * catalog item it is made from. */
export function campaignProductId(campaignId: string, itemId: string): string {
  return `${campaignId}:${itemId}`;
}

export interface StoreCampaignItem {
  itemId: string;
  price: number;
  /** The campaign price for customers who have not activated a device, or
   * null for the same price as members. */
  nonMemberPrice: number | null;
  /** The short name the popup uses ("Combo máy + gối"). */
  label: string;
  /** A ribbon on the popup's tile for this item ("Quà trọn bộ"), or null. */
  tag: string | null;
}

/** A fixed price on chosen products for a fixed window, and the popup that
 * announces it — `store_campaigns` (202612081300). The window is applied in
 * the query, so a campaign is only ever returned while it is live. */
export interface StoreCampaign {
  id: string;
  priceLabel: string;
  items: StoreCampaignItem[];
  eyebrow: string | null;
  title: string;
  body: string | null;
  note: string | null;
  cta: string;
  /** Null means the picture bundled with the app. */
  imageUrl: string | null;
  /** Where it shows, set in the console's "Popup quà tặng" tab
   * (202612101000). Each defaults to on, which is what builds that do not
   * read these columns (1.0.7 as shipped) do unconditionally. */
  placement: {
    /** The popup each time the Store tab is opened. */
    storePopup: boolean;
    /** The red tag beside "−50%" on a covered product. */
    storeTag: boolean;
    /** The popup on the Roadmap tab, once per account, from `roadmapFromDay`. */
    roadmap: boolean;
    roadmapFromDay: number;
  };
  /** The campaign's items as products of their own, at the campaign's
   * price — what the popup's "Đặt hàng" orders. NOT in the store's pager:
   * see `campaignProducts`. */
  products: StoreItemRow[];
}

interface StoreCatalog {
  categories: StoreCategoryRow[];
  campaign: StoreCampaign | null;
}

export interface StoreCategoryRow {
  id: string;
  title: string;
  hasTrial: boolean;
  isPrimary: boolean;
  items: StoreItemRow[];
}

function storeCategoriesQueryKey(market: StoreMarket) {
  return ['store_catalog', market] as const;
}

function campaignItems(raw: unknown): StoreCampaignItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const row = entry as Record<string, unknown>;
    const itemId = typeof row.item_id === 'string' ? row.item_id : null;
    const price = typeof row.price === 'number' ? row.price : Number(row.price);
    if (!itemId || !Number.isFinite(price) || price <= 0) return [];
    const guest = row.non_member_price == null ? NaN : Number(row.non_member_price);
    return [{
      itemId,
      price,
      nonMemberPrice: Number.isFinite(guest) && guest > 0 ? guest : null,
      label: typeof row.label === 'string' ? row.label : '',
      tag: typeof row.tag === 'string' && row.tag.trim() ? row.tag : null,
    }];
  });
}

/** The live campaign for a market, or null. A failure here — the table not
 * there yet, a bad row — is "no campaign", never a broken store. */
async function fetchStoreCampaign(market: StoreMarket): Promise<StoreCampaign | null> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('store_campaigns')
    .select('id, price_label, items, popup_eyebrow, popup_title, popup_body, popup_note, popup_cta, popup_image_url, show_store_popup, show_store_tag, show_roadmap, roadmap_from_day')
    .eq('market', market)
    .lte('starts_at', now)
    .gt('ends_at', now)
    .order('starts_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const items = campaignItems(data.items);
  if (items.length === 0) return null;
  return {
    id: data.id,
    priceLabel: data.price_label,
    items,
    eyebrow: data.popup_eyebrow,
    title: data.popup_title,
    body: data.popup_body,
    note: data.popup_note,
    cta: data.popup_cta,
    imageUrl: data.popup_image_url,
    placement: {
      storePopup: data.show_store_popup !== false,
      storeTag: data.show_store_tag !== false,
      roadmap: data.show_roadmap !== false,
      roadmapFromDay: data.roadmap_from_day ?? 3,
    },
    products: [],
  };
}

/**
 * A campaign's items as products of their OWN: "Quà Tết · Máy TheraNECK+" at
 * the campaign's price, built from the catalog item it is a version of (same
 * picture, same description), so a campaign row only has to name an item and
 * a price. An entry naming an item the catalog does not have is dropped.
 *
 * Kept OUT of the store's pager (owner, 2026-12-08, third pass): the pager
 * shows the catalog as it always was, at the member price, with a "Quà Tết"
 * tag beside the "−50%" on the items the campaign covers. These products are
 * reached only through the campaign popup, whose "Đặt hàng" orders one —
 * which is what sends the campaign's id with the order and makes the server
 * charge the campaign price. "Mua ngay" on the page orders the catalog item
 * at the member price.
 */
function campaignProducts(categories: StoreCategoryRow[], campaign: StoreCampaign): StoreItemRow[] {
  const byId = new Map(categories.flatMap((category) => category.items).map((item) => [item.id, item]));
  return campaign.items.flatMap((entry) => {
    const base = byId.get(entry.itemId);
    if (!base) return [];
    return [{
      ...base,
      id: campaignProductId(campaign.id, base.id),
      baseItemId: base.id,
      campaignId: campaign.id,
      name: `${campaign.priceLabel} · ${entry.label || base.name}`,
      salePrice: entry.price,
      saleLabel: campaign.priceLabel,
      // The campaign's own guest price, never the catalog item's: a guest
      // buying the Quà Tết version pays the Quà Tết guest price.
      nonMemberPrice: entry.nonMemberPrice,
    }];
  });
}

/** Catalog and campaign in one fetch, under one key: the store, the cart,
 * the order form and the trial offer all read prices from the same answer,
 * so none of them can show a campaign price the others do not. */
async function fetchStoreCatalog(market: StoreMarket): Promise<StoreCatalog> {
  const [categories, live] = await Promise.all([fetchStoreCategories(market), fetchStoreCampaign(market)]);
  const products = live ? campaignProducts(categories, live) : [];
  // A campaign none of whose items the catalog has is no campaign at all:
  // there would be nothing for its popup to offer.
  const campaign = live && products.length > 0 ? { ...live, products } : null;
  return { categories, campaign };
}

async function fetchStoreCategories(market: StoreMarket): Promise<StoreCategoryRow[]> {
  const [categoriesRes, itemsRes] = await Promise.all([
    supabase.from('store_categories').select('id, title, has_trial, is_primary, market').eq('market', market).order('sort_order'),
    supabase
      .from('store_items')
      .select('id, category_id, name, description, price_text, discount_percent, non_member_price, accent_color_key, external_link, preview_url, image_url, market')
      .eq('market', market)
      .order('sort_order'),
  ]);
  if (!categoriesRes.error && !itemsRes.error) {
    return categoriesRes.data.map((c) => ({
      id: c.id,
      // Catalog strings come from the matching Admin market. Do not apply
      // the old static translations here: admins can now tailor every
      // product, link and description independently per country.
      title: c.title,
      hasTrial: c.has_trial,
      isPrimary: c.is_primary,
      items: itemsRes.data
        .filter((i) => i.category_id === c.id)
        .map((i) => ({
          id: i.id,
          name: i.name,
          description: i.description ?? '',
          priceText: i.price_text,
          discountPercent: i.discount_percent,
          accent: i.accent_color_key as keyof ThemeColors,
          externalLink: i.external_link,
          previewVideoUrl: i.preview_url,
          imageUrl: i.image_url,
          baseItemId: i.id,
          campaignId: null,
          salePrice: null,
          saleLabel: null,
          nonMemberPrice: i.non_member_price == null ? null : Number(i.non_member_price),
        })),
    }));
  }

  // Keep the existing storefront usable until the live database has run
  // the catalog-market migration. The fallback is deliberately only for
  // the old schema; it disappears as soon as `market` is available.
  const [legacyCategories, legacyItems] = await Promise.all([
    supabase.from('store_categories').select('id, title, has_trial, is_primary').order('sort_order'),
    supabase
      .from('store_items')
      .select('id, category_id, name, description, price_text, discount_percent, accent_color_key, external_link, preview_url')
      .order('sort_order'),
  ]);
  if (legacyCategories.error) throw legacyCategories.error;
  if (legacyItems.error) throw legacyItems.error;
  return legacyCategories.data.map((c) => ({
    id: c.id,
    title: c.title,
    hasTrial: c.has_trial,
    isPrimary: c.is_primary,
    items: legacyItems.data
      .filter((i) => i.category_id === c.id)
      .map((i) => ({
        id: i.id,
        name: i.name,
        description: i.description ?? '',
        priceText: i.price_text,
        discountPercent: i.discount_percent,
        accent: i.accent_color_key as keyof ThemeColors,
        externalLink: i.external_link,
        previewVideoUrl: i.preview_url,
        imageUrl: null,
        baseItemId: i.id,
        campaignId: null,
        salePrice: null,
        saleLabel: null,
        nonMemberPrice: null,
      })),
  }));
}

// Catalog data, including each market's member discount, is Admin-managed.
export function useStoreCategories() {
  // Catalog follows the user's COUNTRY, not the UI language — see
  // useMarket.ts. A VN customer reading the app in English still gets VN
  // prices and VN links.
  const market = useMarket();
  return useQuery({
    queryKey: storeCategoriesQueryKey(market),
    queryFn: () => fetchStoreCatalog(market),
    select: selectCategories,
    staleTime: 5 * 60 * 1000,
    // Catalog changes infrequently; avoid a duplicate request immediately
    // after launch/prefetch while still refreshing during a long session.
  });
}

const selectCategories = (catalog: StoreCatalog) => catalog.categories;
const selectCampaign = (catalog: StoreCatalog) => catalog.campaign;

/** The live campaign for this customer's market, from the same fetch as the
 * catalog — no request of its own. Null while loading and when none is on. */
export function useStoreCampaign(): StoreCampaign | null {
  const market = useMarket();
  const { data } = useQuery({
    queryKey: storeCategoriesQueryKey(market),
    queryFn: () => fetchStoreCatalog(market),
    select: selectCampaign,
    staleTime: 5 * 60 * 1000,
  });
  return data ?? null;
}

/**
 * Whether this customer pays member prices ("thành viên", owner 2026-12-10):
 * they have activated a device in the app — one `user_programs` row is
 * enough — or theirs is an App Review account, which every gate in the app
 * lets through. place-app-order decides the same way from its own reads, so
 * what this shows is what the order is charged.
 *
 * Null while the answer is loading. A read that failed is `false`: callers
 * then show the higher price, and the server — which decides again from its
 * own reads — can only ever charge that or less, never more than the screen
 * said. Both reads are the ones Home already warms under the splash, so this
 * costs no request of its own.
 */
export function useStoreMember(): boolean | null {
  const { session } = useSession();
  const userId = session?.user.id;
  const programs = useActivatedPrograms(userId);
  // The programs read waits for the products read; if that one fails the
  // programs never load, and "still loading" would hold the Store on its
  // skeleton for good. Failed is failed: the higher price, as above.
  const products = useProducts();
  const profile = useProfile(userId);
  if (profile.data?.accountType === 'review') return true;
  if (!userId || programs.isError || products.isError) return false;
  if (!programs.data) return null;
  return programs.data.length > 0;
}

export interface PlaceStoreOrderInput {
  storeItemId: string;
  /** Sent only for a campaign's own item; the server then charges the
   * campaign's price, or refuses the order if the campaign has ended. */
  campaignId?: string;
  customerName: string;
  phone: string;
  address: string;
  quantity: number;
  note?: string;
  /** A gift voucher the customer applied in the form (202612102330). */
  voucherCode?: string;
}

/** place-app-order refused the order because of its voucher — expired, used,
 * not this customer's — before writing anything. The form says why and lets
 * the customer order without it. */
export class VoucherRejectedError extends Error {
  constructor(readonly reason: VoucherRejection) {
    super(`voucher_invalid:${reason}`);
  }
}

async function voucherRejection(error: unknown): Promise<VoucherRejection | null> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response) || response.status !== 409) return null;
  try {
    const body = (await response.clone().json()) as { error?: string; reason?: unknown };
    return body.error === 'voucher_invalid' ? rejectionReason(body.reason) : null;
  } catch {
    return null;
  }
}

export interface PlaceStoreOrderResult {
  ok: true;
  /** Absent on an older deployment of `place-app-order`, which did not push
   * staff itself — see the fallback below. */
  staffNotified?: boolean;
  reference: string;
  threadId: string;
  messageId: string;
  productName: string;
  originalPrice: string;
  discountedPrice: string;
  total: string;
  discountPercent: number;
}

export function usePlaceStoreOrder() {
  return useMutation({
    mutationFn: async (input: PlaceStoreOrderInput): Promise<PlaceStoreOrderResult> => {
      // `pricing: 'tiered'` tells place-app-order this build shows guests
      // their own price. Builds without it showed everyone the member price,
      // so the server charges them that — a customer always pays what their
      // screen said.
      const { data, error } = await invokeFunction<PlaceStoreOrderResult>('place-app-order', { ...input, pricing: 'tiered' });
      if (error) {
        const reason = await voucherRejection(error);
        throw reason ? new VoucherRejectedError(reason) : error;
      }
      if (!data?.ok) throw new Error('order_failed');

      // The staff push, the staff alert and the buyer's own receipt now all
      // come from `place-app-order` itself: firing the push from here meant
      // an order placed on a phone that was then backgrounded, killed or out
      // of signal could reach nobody (owner, 2026-11-01). This stays as the
      // fallback for the two cases where the server did not send it — an
      // older deployment of the function, and a push that failed there — and
      // a push failure must never turn a placed order into an error.
      if (!data.staffNotified) {
        void invokeFunction('dispatch-push', {
          mode: 'chat',
          threadId: data.threadId,
          senderType: 'user',
          preview: `🛒 ${data.productName}`,
        });
      }
      return data;
    },
  });
}

/** Warms both the react-query cache and the native image cache for the
 * Store tab ahead of the user actually opening it — Expo Router's tabs are
 * lazily mounted by default, so without this, both the catalog fetch and
 * every product image decode start cold the first time Store is tapped,
 * which is what made it feel slow right after launch. Called from Home's
 * mount effect (see `app/(tabs)/home.tsx`), the same "prefetch from the
 * previous screen" pattern used for auth screens' background image — just
 * applied to remote/admin-managed data instead of a bundled
 * asset. Safe to call even if Store's own query is already warm/in-flight;
 * `prefetchQuery` is a no-op for fresh data and react-query dedupes
 * concurrent fetches for the same key. */
export async function prefetchStoreCategories(queryClient: QueryClient, market: StoreMarket): Promise<void> {
  const { categories } = await queryClient.fetchQuery({
    queryKey: storeCategoriesQueryKey(market),
    queryFn: () => fetchStoreCatalog(market),
  });
  const urls = categories.flatMap((category) => category.items.map((item) => item.imageUrl).filter((url): url is string => !!url));
  // Warm the same disk cache used by RemoteImage. Downloads run together so
  // a slow first product cannot block every thumbnail after it.
  // Keep cold-start bandwidth available for the current Home content. Warm
  // Store images two at a time instead of opening every download at once.
  for (let index = 0; index < urls.length; index += 2) {
    await Image.prefetch(urls.slice(index, index + 2), { cachePolicy: 'memory-disk' }).catch(() => false);
  }
}
