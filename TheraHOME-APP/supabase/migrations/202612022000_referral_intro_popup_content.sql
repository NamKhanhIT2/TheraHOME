-- Words for the one-time "Mời bạn bè" introduction popup
-- (src/components/ReferralIntroPopup.tsx), editable in WEB Admin →
-- Nội dung ứng dụng. Seeded with the same text the app bundles as its
-- fallback, so nothing changes until an admin edits it.
insert into public.app_config (key, value_vi, value_en, value_ms) values
  ('referral_popup_enabled', 'on', null, null),
  ('referral_popup_title',
   'Mời bạn bè, nhận quà từ TheraHOME',
   'Invite friends, get rewards',
   'Jemput rakan, dapat ganjaran'),
  ('referral_popup_body',
   'Gửi link mời của bạn cho người thân, bạn bè. Mỗi người tải app qua link, bạn được tặng voucher đến 100.000đ. Khi họ đặt hàng, bạn được chọn thêm voucher gấp đôi hoặc bộ miếng dán nóng + gel.',
   'Send your invite link to family and friends. For everyone who installs the app from it, you get a voucher worth up to 100,000đ. When they order, you also choose a double voucher or a free heat patch + gel set.',
   'Hantar pautan jemputan anda kepada keluarga dan rakan. Bagi setiap orang yang memasang aplikasi daripadanya, anda dapat baucar sehingga 100,000đ. Apabila mereka memesan, anda juga boleh pilih baucar berganda atau set tampal haba + gel percuma.'),
  ('referral_popup_cta', 'Xem link mời của tôi', 'See my invite link', 'Lihat pautan jemputan saya')
on conflict (key) do nothing;
