-- The seasonal skin's switch (src/lib/season.ts), editable in WEB Admin →
-- Nội dung ứng dụng. Seeded EMPTY, which is off: nothing changes on any
-- phone until an admin types 'noel' (and, if wanted, the two dates).
insert into public.app_config (key, value_vi, value_en, value_ms) values
  ('seasonal_theme', null, null, null),
  ('seasonal_theme_from', null, null, null),
  ('seasonal_theme_until', null, null, null)
on conflict (key) do nothing;
