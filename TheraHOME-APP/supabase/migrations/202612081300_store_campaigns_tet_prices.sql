-- A store campaign: a fixed price for chosen products for a fixed window,
-- and the popup that announces it on the Store tab (owner, 2026-12-08: "ưu
-- đãi làm quà tặng Tết, máy lẻ 790k, combo 1190k, mỗi lần khách vào tab cửa
-- hàng là hiện banner popup").
--
-- WHY A TABLE AND NOT TWO NEW PRICES ON store_items. The member discount on
-- store_items is a whole percentage of the list price (1.690.000đ × 50% =
-- 845.000đ), and no whole percentage of either list price lands on 790.000đ
-- or 1.190.000đ. Moving the list prices until one did would print an
-- invented "giá gốc" above the Tết price. A campaign states the price it
-- means, carries its own end date, and stops on its own: nobody has to
-- remember to put the prices back after Tết, and the next campaign is a row,
-- not a build.
--
-- The price is enforced where the order is made — place-app-order reads the
-- live campaign for the item's market — so what the app shows is display
-- only, as it already was for the member discount.

create table if not exists public.store_campaigns (
  id text primary key,
  market text not null check (market in ('VN', 'US', 'MALAY')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- The campaign's name ("Quà Tết"). Its items are products of their own
  -- in the app ("Quà Tết · Máy TheraNECK+") beside the catalog items, which
  -- keep their member price; this names them, tags them and heads their
  -- price line in the order message CSKH reads.
  price_label text not null,
  -- [{ "item_id": "<store_items.id>", "price": 790000, "label": "Máy
  -- TheraNECK+", "tag": "Quà trọn bộ" | null }] — in the order the popup
  -- lists them. `price` is in whole units of the market's currency.
  items jsonb not null default '[]'::jsonb,
  popup_eyebrow text,
  popup_title text not null,
  popup_body text,
  popup_note text,
  popup_cta text not null,
  -- Null shows the picture bundled with the app.
  popup_image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_campaigns_window check (ends_at > starts_at),
  constraint store_campaigns_items_is_array check (jsonb_typeof(items) = 'array')
);

create index if not exists store_campaigns_market_window
  on public.store_campaigns (market, starts_at, ends_at);

alter table public.store_campaigns enable row level security;

-- Readable by anyone signed in, like the catalog it prices. Written only by
-- the service role (the console or a migration); there is no write policy.
drop policy if exists "signed-in users read store campaigns" on public.store_campaigns;
create policy "signed-in users read store campaigns"
  on public.store_campaigns for select
  to authenticated
  using (true);

grant select on public.store_campaigns to authenticated;

-- Quà Tết 2027. Ends at the end of 27/01, the last day an order can still
-- be promised before Tết (Mùng 1 = 06/02/2027).
insert into public.store_campaigns (
  id, market, starts_at, ends_at, price_label, items,
  popup_eyebrow, popup_title, popup_body, popup_note, popup_cta
) values (
  'tet-2027-vn',
  'VN',
  '2026-12-08 00:00:00+07',
  '2027-01-28 00:00:00+07',
  'Quà Tết',
  '[
    {"item_id": "item-1789442043284-vn", "price": 1190000, "label": "Combo máy + gối", "tag": "Quà trọn bộ"},
    {"item_id": "neck-plus", "price": 790000, "label": "Máy TheraNECK+", "tag": null}
  ]'::jsonb,
  'QUÀ TẾT THERAHOME',
  'Tết trao yêu thương',
  'Quà cho bố mẹ thư giãn cổ vai gáy mỗi tối, có lộ trình 14 ngày đồng hành trên app.',
  'Ưu đãi đến hết ngày 27/01/2027',
  'Đặt hàng'
)
on conflict (id) do nothing;

-- Applied 2026-12-08 with price_label 'Giá Tết' and popup_cta 'Chọn quà Tết';
-- both changed by hand the same evening (owner: Quà Tết is a product of its
-- own at its own price, and the button says "Đặt hàng"). The values above
-- are the live ones.
