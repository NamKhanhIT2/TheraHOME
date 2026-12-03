-- Knowledge base entries for app features the original prompt never
-- covered (2026-12-03): written from the app's own screens and labels
-- (src/lib/i18n.ts, app/profile/index.tsx, app/profile/referral.tsx).
-- Upserts on (source, source_ref); safe to re-run after editing.
insert into public.ai_knowledge (title, body, source, source_ref, status) values
  ($k$Mời bạn bè: link mời / link chia sẻ app ở đâu, cách gửi link$k$, $k$Link mời (link chia sẻ app) của mỗi người nằm ở mục "Mời bạn bè":
1. Ở Trang chủ, bấm ảnh đại diện tròn ở góc trên bên trái để mở Hồ sơ.
2. Bấm "Mời bạn bè".
3. Ở ô "Link mời của bạn": bấm "Sao chép" để copy link, hoặc bấm "Gửi link" để gửi thẳng qua Zalo, Messenger, tin nhắn…
Ngay dưới link có "Mã mời" riêng của bạn (ví dụ TH7K42). Người được mời bấm link sẽ được đưa tới App Store hoặc Google Play để tải TheraHOME.
Màn này cũng có "Người đã tải app" và "Người đã đặt hàng" (số người bạn đã mời), và "Voucher và quà của bạn".$k$, 'app', 'referral-link', 'published'),
  ($k$Mời bạn bè nhận được gì: voucher, quà, thể lệ chương trình giới thiệu$k$, $k$Chương trình "Mời bạn bè, nhận quà" (xem đầy đủ ở Hồ sơ → "Mời bạn bè" → "Thể lệ"):
1. Mỗi tài khoản có một link và mã mời riêng.
2. Người được mời cần tải app, tạo tài khoản mới (trong vòng 30 ngày) trên điện thoại chưa từng dùng TheraHOME và chưa mua máy.
3. Với mỗi người được mời hợp lệ, bạn nhận voucher dùng khi mua máy/combo hoặc khi mua gối, miếng dán (giá trị voucher hiện trong màn "Mời bạn bè").
4. Ngay khi người được mời đặt hàng trong app (hoặc kích hoạt máy mua ở nơi khác), bạn được chọn voucher gấp đôi hoặc một phần quà (bộ miếng dán nóng + gel). Voucher dùng được ngay.
5. Voucher có hạn 6 tháng, tự trừ khi bạn đặt hàng trong app (tab Sản phẩm), mỗi đơn một voucher. Mỗi tháng nhận tối đa 10 voucher mỗi loại.
6. Phần quà bị thu hồi nếu đơn của người được mời bị huỷ khi bạn chưa dùng quà, và không áp dụng khi đơn dùng số điện thoại của chính bạn.
Chỉ nêu số tiền voucher nếu khách đã thấy trong app; nếu khách hỏi chính xác bao nhiêu, mời khách xem trong màn "Mời bạn bè".$k$, 'app', 'referral-rules', 'published'),
  ($k$Được bạn bè giới thiệu thì nhập mã mời ở đâu$k$, $k$Nếu bạn được người quen giới thiệu nhưng không tải app qua link mời của họ:
1. Hồ sơ (bấm ảnh đại diện góc trên bên trái Trang chủ) → "Mời bạn bè".
2. Kéo xuống phần "Bạn được bạn bè giới thiệu?", nhập mã mời của người giới thiệu (ví dụ TH7K42), bấm "Xác nhận".
Mã mời chỉ áp dụng cho tài khoản tạo trong 30 ngày gần đây, chưa mua máy và chưa đặt hàng trong app, trên điện thoại chưa từng dùng TheraHOME với tài khoản khác. Không nhập được mã của chính mình.$k$, 'app', 'referral-enter-code', 'published'),
  ($k$Voucher giới thiệu bạn bè dùng thế nào khi đặt hàng$k$, $k$Voucher từ chương trình Mời bạn bè được tự động trừ khi bạn đặt hàng ở tab Sản phẩm → "Mua ngay": màn đặt hàng hiện dòng "Voucher giới thiệu bạn bè" và số tiền được giảm. Mỗi đơn dùng một voucher. Xem các voucher đang có, hạn dùng và quà ở Hồ sơ → "Mời bạn bè" → "Voucher và quà của bạn". Nếu chọn nhận quà, TheraHOME sẽ gọi xác nhận trước khi giao.$k$, 'app', 'referral-voucher', 'published'),
  ($k$Link tải ứng dụng TheraHOME (App Store, Google Play)$k$, $k$Ứng dụng TheraHOME có trên App Store (iPhone, iPad) và Google Play (Android): tìm "TheraHOME".
- iPhone/iPad: https://apps.apple.com/app/id6803739232
- Android: https://play.google.com/store/apps/details?id=ai.therahome
Muốn giới thiệu cho người quen thì nên gửi link mời riêng ở Hồ sơ → "Mời bạn bè" → "Gửi link": người đó vẫn tải được app như trên, và bạn nhận được voucher theo thể lệ.$k$, 'app', 'download-link', 'published'),
  ($k$Điểm danh hôm nay, chuỗi ngày tập liên tiếp$k$, $k$Điểm danh: tab Cộng đồng → "Điểm danh hôm nay": chọn "Cảm nhận hôm nay", xem tiến độ (đã hoàn thành ngày mấy), có thể bật "Hiển thị trong cộng đồng" để bài điểm danh hiện trên bảng tin cho mọi người cổ vũ, rồi bấm "Điểm danh" (đã điểm danh thì là "Cập nhật điểm danh").
Chuỗi "ngày liên tiếp" là số ngày tập liền nhau, hiện dưới tên ở Hồ sơ.$k$, 'app', 'check-in', 'published'),
  ($k$Khảo sát & đánh giá giai đoạn trong lộ trình$k$, $k$Cuối mỗi giai đoạn của lộ trình có "Khảo sát & đánh giá giai đoạn" trong tab Lộ trình. Thẻ khảo sát mở khi bạn hoàn thành ngày cuối của giai đoạn đó (trước đó sẽ ghi "Hoàn thành Ngày … để mở khoá"). Bấm "Làm khảo sát", trả lời từng câu rồi bấm "Gửi câu trả lời". Câu trả lời giúp TheraHOME đồng hành với bạn tốt hơn; có thể "Làm lại".$k$, 'app', 'phase-survey', 'published'),
  ($k$Thông báo trong app (chuông), bật tắt thông báo$k$, $k$Xem thông báo: bấm biểu tượng chuông ở góc trên bên phải Trang chủ. Ở đây có tin từ TheraHOME, báo cáo tuần, phản hồi cộng đồng, tin nhắn của đội ngũ hỗ trợ…
Bật/tắt nhắc tập và nhắc uống nước: Hồ sơ → "Nhắc nhở tập luyện". Nếu điện thoại không hiện thông báo: vào Cài đặt của điện thoại → Thông báo → TheraHOME → cho phép.$k$, 'app', 'notifications', 'published'),
  ($k$Apple Health: kết nối, số bước chân, thẻ Vận động$k$, $k$Chỉ có trên iPhone. TheraHOME đọc (không ghi) số bước chân, quãng đường đi bộ/chạy, số tầng cầu thang và vòng vận động hôm nay từ ứng dụng Sức khoẻ (Apple Health), hiện ở thẻ "Vận động" trên Trang chủ, ngay dưới phần uống nước. Xem tình trạng kết nối: Hồ sơ → "Apple Health". Bật/tắt từng mục: Cài đặt của iPhone › Sức khoẻ › Truy cập & Thiết bị dữ liệu › TheraHOME. Số liệu chỉ nằm trên máy, không tải lên máy chủ. iPad và Android không có mục này.$k$, 'app', 'apple-health', 'published'),
  ($k$Nhờ chuyên viên xem tư thế / chấm bài tập qua video$k$, $k$Trong màn tập của mỗi ngày có thẻ "Chấm bài tập qua video" (quay vài giây lúc đang tập rồi gửi để chuyên viên nhận xét). Tính năng này thuộc các gói Premium, mà hiện TheraHOME chưa bán gói trong app, nên thẻ đang khoá.
Muốn chuyên viên xem tư thế ngay: gửi ảnh hoặc video qua "Đội ngũ hỗ trợ TheraHOME" (chat gửi được ảnh, video), hoặc đặt lịch gọi video với chuyên viên (Trang chủ → thẻ "Gặp chuyên viên" → "Đặt lịch mới").$k$, 'app', 'form-review', 'published'),
  ($k$Bài viết, gợi ý từ TheraHOME$k$, $k$Ở cuối Trang chủ có mục "Gợi ý cho bạn" với bài viết mới của TheraHOME; bấm "Xem tất cả" để xem toàn bộ bài viết chính thức trong tab Cộng đồng.$k$, 'app', 'articles', 'published'),
  ($k$Nâng cấp gói, gói Premium, mua gói trong app$k$, $k$Hồ sơ có mục "Nâng cấp gói", nhưng hiện TheraHOME chưa bán gói đăng ký trong app (màn này ghi chưa có gói nào). Khách vẫn dùng đầy đủ các tính năng miễn phí: lộ trình (sau khi kích hoạt), dùng thử, tập cùng chuyên viên qua camera, đặt lịch gặp chuyên viên, chat với đội ngũ hỗ trợ. Đừng mời khách mua gói.$k$, 'app', 'plans', 'published')
on conflict (source, source_ref) where source_ref is not null
  do update set title = excluded.title, body = excluded.body, status = excluded.status;
