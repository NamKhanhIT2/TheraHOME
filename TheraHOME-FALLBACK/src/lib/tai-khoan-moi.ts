import "server-only";
import { db, layEnv } from "@/lib/d1";
import { bamMatKhau, maHoa } from "@/lib/bao-mat";

/**
 * Tạo tài khoản mới chỉ trong D1, dùng được ngay — kể cả khi Supabase sập.
 * `tai_khoan_cho` giữ việc tạo user trên Supabase Auth cho worker đồng bộ
 * (cron/dong-bo-hai-chieu.js → taoTaiKhoan), với ĐÚNG id cấp ở đây.
 * matKhau = null: đăng ký bằng Google/Apple, Supabase tạo user không mật khẩu.
 * Trả về id, hoặc "" khi thiếu secret KHOA_MAT_KHAU_CHO. (10/12/2026)
 */
export async function taoTaiKhoanWeb(email: string, matKhau: string | null): Promise<string> {
  const env = (await layEnv()) as unknown as Record<string, string | undefined>;
  const khoa = env.KHOA_MAT_KHAU_CHO ?? process.env.KHOA_MAT_KHAU_CHO;
  if (matKhau && !khoa) return "";

  const d = await db();
  const id = crypto.randomUUID();
  const bayGio = new Date().toISOString();
  // Bản sao `profiles` tạm theo đúng mặc định của app (handle_new_user + giá
  // trị mặc định cột). Lần kéo sau khi Supabase tạo xong sẽ ghi đè bằng dòng thật.
  const hoSo = {
    id,
    email,
    full_name: null,
    username: null,
    avatar_url: null,
    account_type: "normal",
    access_level: "free",
    expires_at: null,
    locked: false,
    deleted_at: null,
    onboarding_completed: false,
    country: null,
    country_confirmed: false,
    language: "vi",
    language_explicit: false,
    created_at: bayGio,
    updated_at: bayGio,
  };

  const cau = [
    d.prepare("INSERT INTO tai_khoan (id, email, email_thuong, loai, bi_khoa, cap_nhat_luc) VALUES (?,?,?,'normal',0,?)").bind(id, email, email, bayGio),
    d
      .prepare("INSERT INTO tai_khoan_cho (user_id, email, mat_khau_ma_hoa, ho_so, tao_luc) VALUES (?,?,?,?,?)")
      .bind(id, email, matKhau && khoa ? await maHoa(matKhau, khoa) : null, JSON.stringify({ dang_ky_tu: "web" }), Date.now()),
    d.prepare("INSERT INTO ban_sao (bang, khoa, chu, nhom, du_lieu) VALUES ('profiles', ?, ?, NULL, ?)").bind(id, id, JSON.stringify(hoSo)),
  ];
  if (matKhau) {
    cau.push(d.prepare("INSERT INTO mat_khau_web (user_id, bam, cap_nhat_luc) VALUES (?,?,?)").bind(id, await bamMatKhau(matKhau), bayGio));
  }
  await d.batch(cau);
  return id;
}
