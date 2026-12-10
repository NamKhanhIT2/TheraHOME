/* Chép từ TheraHOME-APP/src/lib/mockData.ts (questions, countryQuestion) và
 * app/(onboarding)/country.tsx (mapSelection, marketForCountryOption).
 * Sửa bên app thì sửa ở đây theo. (10/12/2026) */

export type CauHoi = { key: string; title: string; subtitle?: string; options: string[]; multi?: boolean };

export const CAU_HOI: CauHoi[] = [
  { key: "goal_main", title: "Mục tiêu chính của bạn là gì?", subtitle: "Chọn mục tiêu phù hợp nhất để chúng tôi cá nhân hóa lộ trình cho bạn.", options: ["Ngủ ngon hơn", "Làm việc đỡ mỏi hơn", "Xây dựng thói quen chăm sóc cột sống", "Tất cả – Lộ trình toàn diện"] },
  { key: "priority_zone", title: "Khu vực bạn muốn ưu tiên?", subtitle: "Chọn 1 khu vực để cá nhân hoá bài tập phù hợp nhất cho bạn.", options: ["Cổ – vai – gáy", "Lưng & tư thế", "Toàn thân"] },
  { key: "home_reason", multi: true, title: "Điều gì khiến bạn chọn chăm sóc tại nhà?", options: ["Tiết kiệm thời gian và chi phí", "Muốn có người hướng dẫn mỗi ngày", "Muốn chủ động chăm sóc cơ thể tại nhà"] },
  { key: "tension_level", title: "Cơ thể bạn thường cảm thấy thế nào?", options: ["Thoải mái, ít căng mỏi", "Thỉnh thoảng căng mỏi", "Thường xuyên căng mỏi", "Khó chịu gần như mỗi ngày"] },
  { key: "tension_timing", multi: true, title: "Khi nào bạn thường cảm thấy căng mỏi nhất?", options: ["Sau khi ngủ dậy", "Khi ngồi hoặc làm việc lâu", "Vào cuối ngày", "Cả ngày"] },
  { key: "age_group", title: "Bạn thuộc nhóm tuổi nào?", options: ["Dưới 25", "25–34", "35–44", "45–54", "55+"] },
  { key: "daily_activity", title: "Một ngày của bạn thường vận động như thế nào?", subtitle: "Chọn mức phù hợp nhất với thói quen và lối sống hiện tại của bạn.", options: ["Ngồi, cúi làm việc nhiều", "Đứng hoặc đi lại nhiều", "Lao động/vận động thể chất nhiều", "Kết hợp cả ngồi và vận động"] },
  { key: "daily_time", title: "Bạn có thể dành bao nhiêu thời gian mỗi ngày để chăm sóc cơ thể?", subtitle: "Thời gian phù hợp sẽ giúp bạn duy trì thói quen và đạt hiệu quả tốt nhất.", options: ["10–20 phút", "20–30 phút", "30 phút trở lên"] },
];

export const QUOC_GIA = [
  { option: "VIET NAM", nhan: "Việt Nam", co: "🇻🇳", language: "vi", country: "VN" },
  { option: "US/EU", nhan: "Mỹ / Châu Âu", co: "🇺🇸", language: "en", country: "US" },
  { option: "MALAY", nhan: "Malaysia", co: "🇲🇾", language: "ms", country: "MALAY" },
] as const;
