/* Bài đọc chính thức đóng gói sẵn trong app (TheraHOME-APP/src/lib/
 * officialArticles.ts, bản tiếng Việt). Web là bảng điều khiển tiếng Việt
 * nên chỉ mang bản vi. (09/12/2026) */

export type BaiDoc = { id: string; tag: string; tieuDe: string; tomTat: string; than: string[]; phutDoc: number; ngay: string };

export const BAI_DOC: BaiDoc[] = [
  {
    id: "therahome-safe-home-recovery",
    tag: "Hướng dẫn",
    tieuDe: "5 nguyên tắc an toàn khi tập luyện tại nhà",
    tomTat: "Những lưu ý đơn giản giúp bạn tập đúng nhịp, theo dõi cơ thể và duy trì lộ trình an toàn hơn.",
    phutDoc: 4,
    ngay: "2026-08-17T08:00:00.000Z",
    than: [
      "Tập luyện tại nhà hiệu quả không đến từ việc tập càng nhiều càng tốt. Điều quan trọng là tập đúng hướng dẫn, đều đặn và biết lắng nghe phản ứng của cơ thể.",
      "1. Xem hết video hướng dẫn trước khi bắt đầu. Chuẩn bị đủ không gian và dụng cụ để không phải dừng giữa buổi tập.",
      "2. Thực hiện chậm và trong biên độ thoải mái. Không cố vượt qua cảm giác đau nhói, tê lan hoặc chóng mặt.",
      "3. Ghi nhận mức độ khó chịu mỗi ngày. Biểu đồ tiến trình giúp bạn và đội ngũ TheraHOME nhận ra xu hướng thay đổi thay vì chỉ dựa vào cảm giác của một ngày.",
      "4. Nghỉ ngắn khi cần và uống đủ nước. Một buổi tập nhẹ nhưng đúng kỹ thuật vẫn có giá trị cho quá trình tập luyện.",
      "5. Dừng tập và tham khảo ý kiến bác sĩ nếu cảm giác khó chịu tăng rõ rệt, xuất hiện yếu tay chân hoặc cảm giác bất thường kéo dài.",
      "Hãy hoàn thành từng ngày theo đúng thứ tự trong lộ trình. Sự đều đặn và an toàn quan trọng hơn tốc độ.",
    ],
  },
];
