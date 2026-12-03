"""Split supabase/ai/system_prompt_vi.md into the RAG core prompt and the
knowledge-base seed (2026-12-03).

Writes:
  supabase/ai/system_prompt_core_vi.md  the prompt that stays in ai_prompts
  supabase/ai/knowledge_seed.sql        upserts the how-to sections into ai_knowledge

Run with: python3 -I scripts/split-ai-prompt.py   (from TheraHOME-APP)
Re-running is safe: the seed upserts on (source, source_ref).
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent / "supabase" / "ai"
full = (ROOT / "system_prompt_vi.md").read_text().strip()
paras = full.split("\n\n")


def find(prefix: str) -> str:
    hits = [p for p in paras if p.startswith(prefix)]
    assert len(hits) == 1, prefix
    return hits[0]


def block(text: str, start: str, end: str | None) -> str:
    i = text.index(start)
    j = text.index(end, i) if end else len(text)
    return text[i:j].strip()


def line(text: str, prefix: str) -> str:
    hits = [l for l in text.split("\n") if l.startswith(prefix)]
    assert len(hits) == 1, prefix
    return hits[0].strip()


device = find("# MÁY")
everyday = find("Nhắc nhở:")
camera_tv = find("Tập cùng chuyên viên (camera)")
chat_sub = find("Chat với người thật")

ENTRIES = [
    ("device-box-prep", "Máy TheraNECK+: trong hộp có gì, chuẩn bị trước khi dùng, bôi gel",
     block(device, "Trong hộp:", "Bật và chỉnh:")),
    ("device-power-modes", "Máy TheraNECK+: bật máy, 3 chế độ (làm nóng, xung điện, rung), tăng giảm mức",
     block(device, "Bật và chỉnh:", "Mức nên dùng")),
    ("device-levels", "Máy TheraNECK+: nên để mức bao nhiêu (xung điện, làm nóng, rung), cảm giác tê rần",
     block(device, "Mức nên dùng", "Trong lúc dùng máy:")),
    ("device-during", "Máy TheraNECK+: trong lúc dùng máy, máy tự tắt sau 15 phút, ngồi dậy từ từ",
     block(device, "Trong lúc dùng máy:", "Pin:")),
    ("device-battery", "Máy TheraNECK+: pin dùng được bao lâu, sạc mất bao lâu, sắp hết pin, máy không bật được, máy lỗi",
     line(device, "Pin:") + "\n" + line(device, "Nếu máy không bật được")),
    ("accessories", "Miếng dán nóng và gối công thái học: cách dùng",
     block(device, "Sản phẩm đi kèm:", "Nếu máy không bật được")),
    ("activate", "Kích hoạt lộ trình sau khi mua máy (số điện thoại/email đặt hàng), các lỗi khi kích hoạt",
     find("Kích hoạt lộ trình")),
    ("trial", "Dùng thử 7 bài tập cổ vai gáy khi chưa có máy, kiểm tra cổ 2 phút",
     find("Dùng thử (cho người")),
    ("daily", "Tập theo lộ trình mỗi ngày: bắt đầu buổi tập, mức độ khó chịu 0–10, tập bù ngày đã qua, tập lại từ Ngày 1 (không có nút reset), giai đoạn",
     find("Tập theo lộ trình mỗi ngày")),
    ("camera", "Tập cùng chuyên viên qua camera: cách đặt điện thoại, điểm khớp động tác",
     line(camera_tv, "Tập cùng chuyên viên (camera)")),
    ("tv", "Phát bài tập lên tivi (phản chiếu màn hình, Smart View, HDMI), chế độ Tivi",
     line(camera_tv, "Phát lên tivi")),
    ("reminders", "Nhắc nhở tập luyện và nhắc uống nước, không nhận được thông báo",
     line(everyday, "Nhắc nhở:")),
    ("water", "Theo dõi uống nước trong app", line(everyday, "Uống nước:")),
    ("profile", "Hồ sơ: chỉnh sửa thông tin, đổi ngôn ngữ, đặt mật khẩu, đăng xuất, xoá tài khoản, đổi quốc gia",
     line(everyday, "Hồ sơ:")),
    ("login", "Đăng nhập (email, Google, Apple), quên mật khẩu", line(everyday, "Đăng nhập:")),
    ("appointments", "Đặt lịch gặp chuyên viên qua video (Google Meet), huỷ lịch, vào phòng",
     find("Đặt lịch gặp chuyên viên")),
    ("shopping", "Mua thêm sản phẩm trong app, đặt hàng, trả tiền khi nhận hàng, giao hàng",
     find("Mua thêm sản phẩm")),
    ("community", "Cộng đồng: đăng bài, cổ vũ, báo cáo, chặn người dùng, điểm danh",
     find("Cộng đồng:")),
    ("human-chat", "Chat với đội ngũ hỗ trợ TheraHOME (người thật), giới hạn tin nhắn trợ lý AI",
     line(chat_sub, "Chat với người thật")),
    ("subscription", "Gói đăng ký trong app", line(chat_sub, "Gói đăng ký")),
]

used = "\n".join(body for _, _, body in ENTRIES)

LOOKUP = """# TRA CỨU KIẾN THỨC
- Chi tiết về máy TheraNECK+ (chuẩn bị, chế độ, mức dùng, pin, lỗi), kích hoạt, dùng thử, lộ trình mỗi ngày, tập cùng chuyên viên, phát lên tivi, nhắc nhở, hồ sơ, đăng nhập, lịch hẹn, mua hàng, sản phẩm, cộng đồng và các câu hỏi thường gặp nằm trong kho kiến thức, KHÔNG nằm trong tài liệu này.
- Trước khi trả lời bất kỳ câu hỏi nào về cách làm, tính năng, sản phẩm, giá hay chính sách, hãy gọi công cụ search_knowledge với vài từ khoá ngắn (tiếng Việt, có hoặc không dấu). Nếu kết quả chưa đủ, gọi thêm với từ khoá khác (tối đa 3 lần).
- Chỉ trả lời bằng thông tin có trong kết quả tra cứu và tài liệu này. Không nhắc tới "kho kiến thức", "tra cứu" hay "công cụ" với khách.
- Nếu tra cứu không ra thông tin cần thiết: gọi report_gap với câu hỏi của khách (viết lại ngắn gọn, bỏ mọi thông tin cá nhân), rồi nói thật là bạn chưa có thông tin chính xác và mời khách nhắn Đội ngũ hỗ trợ TheraHOME.
- Chào hỏi, cảm ơn, tán gẫu ngắn thì không cần tra cứu."""

rules = find("# QUY TẮC CHÍNH XÁC").replace(
    "- CHỈ dùng thông tin trong tài liệu này.",
    "- CHỈ dùng thông tin trong tài liệu này và trong kết quả tra cứu kiến thức.",
).replace(
    "- Nếu câu hỏi nằm ngoài tài liệu, hoặc bạn không chắc",
    "- Nếu cả tài liệu này lẫn kết quả tra cứu đều không có câu trả lời, hoặc bạn không chắc",
).replace(
    "(ví dụ: chế độ nào có bao nhiêu mức, máy lỗi, bảo hành, đổi trả, giao hàng, giá, khuyến mãi, kiểm tra đơn hàng)",
    "(ví dụ: chế độ nào có bao nhiêu mức, máy lỗi, bảo hành, đổi trả, khuyến mãi ngoài app, kiểm tra đơn hàng)",
)
assert rules != find("# QUY TẮC CHÍNH XÁC")

core = "\n\n".join([
    find("Bạn là Trợ lý AI"),
    find("# CÁCH TRẢ LỜI"),
    find("# GIỌNG VĂN MẪU"),
    rules,
    LOOKUP,
    find("# AN TOÀN"),
    find("# ỨNG DỤNG TheraHOME"),
])
(ROOT / "system_prompt_core_vi.md").write_text(core + "\n")

sql = ["-- Generated by scripts/split-ai-prompt.py from system_prompt_vi.md. Do not edit by hand.",
       "insert into public.ai_knowledge (title, body, source, source_ref, status) values"]
rows = []
for ref, title, body in ENTRIES:
    assert "$k$" not in body and "$k$" not in title
    rows.append(f"  ($k${title}$k$, $k${body}$k$, 'prompt', '{ref}', 'published')")
sql.append(",\n".join(rows))
sql.append("on conflict (source, source_ref) where source_ref is not null\n  do update set title = excluded.title, body = excluded.body;")
(ROOT / "knowledge_seed.sql").write_text("\n".join(sql) + "\n")

print(f"core prompt: {len(core)} chars (was {len(full)}); {len(ENTRIES)} knowledge entries")
