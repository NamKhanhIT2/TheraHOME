"use client";

import { useActionState, useEffect, useRef, useState, useTransition, useSyncExternalStore } from "react";
import Script from "next/script";
import { Icon } from "@/components/Icon";
import { dangNhapApple, dangNhapGoogle, dangNhapMatKhau, type KetQua } from "./hanh-dong";
import s from "./dang-nhap.module.css";

/* Màn đăng nhập, theo AuthScreenShell của app (chế độ signIn).
 *
 * Khác app ở hai chỗ, đều vì web không làm được như app:
 *  - Không có "Tạo tài khoản": tạo tài khoản cần gửi email xác nhận, việc đó
 *    nằm trên Supabase. Người mới được đưa sang tải app.
 *  - "Quên mật khẩu?" không gửi mã ở đây, cùng lý do — nó chỉ đường sang app.
 * (09/12/2026) */

type GoogleId = {
  accounts: {
    id: {
      initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }): void;
      renderButton(el: HTMLElement, o: Record<string, unknown>): void;
    };
  };
};
type AppleId = {
  auth: {
    init(o: Record<string, unknown>): void;
    signIn(): Promise<{ authorization: { id_token: string } }>;
  };
};

const APP_STORE = "https://apps.apple.com/vn/app/therahome/id6803739232";
const PLAY = "https://play.google.com/store/apps/details?id=ai.therahome";

function GoogleG({ size = 27 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z" />
      <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z" />
      <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z" />
      <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z" />
    </svg>
  );
}

function AppleLogo({ size = 27 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path fill="#000" d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
  );
}

const khongDangKy = () => () => {};

export function FormDangNhap({ googleClientId, appleServicesId }: { googleClientId: string | null; appleServicesId: string | null }) {
  const [kq, guiMatKhau, dangGui] = useActionState<KetQua, FormData>(dangNhapMatKhau, undefined);
  const [loiNgoai, setLoiNgoai] = useState<string | null>(null);
  const [dangNgoai, batDauNgoai] = useTransition();
  const [dinhDanh, setDinhDanh] = useState("");
  const [matKhau, setMatKhau] = useState("");
  const [hienMatKhau, setHienMatKhau] = useState(false);
  const [nhacQuen, setNhacQuen] = useState(false);
  const [googleSan, setGoogleSan] = useState(false);
  const lopGoogle = useRef<HTMLDivElement>(null);
  // Đọc user agent sau khi gắn vào trang, không phải lúc render, để HTML của
  // máy chủ và của trình duyệt giống nhau.
  // Máy chủ không biết máy khách: render PLAY, sau hydrate đọc userAgent.
  const linkApp = useSyncExternalStore(
    khongDangKy,
    () => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? APP_STORE : PLAY),
    () => PLAY,
  );

  const ban = dangGui || dangNgoai;
  const loi = loiNgoai ?? kq?.loi ?? null;

  useEffect(() => {
    if (!googleSan || !googleClientId || !lopGoogle.current) return;
    const g = (window as unknown as { google?: GoogleId }).google;
    if (!g) return;
    g.accounts.id.initialize({
      client_id: googleClientId,
      callback: ({ credential }) => {
        setLoiNgoai(null);
        batDauNgoai(async () => {
          const r = await dangNhapGoogle(credential);
          if (r?.loi) setLoiNgoai(r.loi);
        });
      },
    });
    g.accounts.id.renderButton(lopGoogle.current, { type: "icon", shape: "circle", size: "large" });
  }, [googleSan, googleClientId]);

  async function apple() {
    const a = (window as unknown as { AppleID?: AppleId }).AppleID;
    if (!a || !appleServicesId) return;
    setLoiNgoai(null);
    try {
      a.auth.init({ clientId: appleServicesId, scope: "email", redirectURI: window.location.origin + "/dang-nhap", usePopup: true });
      const r = await a.auth.signIn();
      batDauNgoai(async () => {
        const kqApple = await dangNhapApple(r.authorization.id_token);
        if (kqApple?.loi) setLoiNgoai(kqApple.loi);
      });
    } catch (e) {
      // Người dùng tự đóng hộp Apple thì im lặng, như app.
      if ((e as { error?: string })?.error !== "popup_closed_by_user") setLoiNgoai("Đăng nhập Apple chưa được. Bạn hãy thử lại.");
    }
  }

  const coTheGui = !!dinhDanh.trim() && !!matKhau && !ban;

  return (
    <main className={s.man}>
      {googleClientId ? (
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={() => setGoogleSan(true)} />
      ) : null}
      {appleServicesId ? (
        <Script src="https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/vi_VN/appleid.auth.js" strategy="afterInteractive" />
      ) : null}
      <div className={s.cuon}>
        <div className={s.thuongHieu}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brandmark.webp" alt="" className={s.logo} />
          <div className={s.tenHieu}>
            Thera<span>HOME</span>
          </div>
        </div>

        <div className={s.the}>
          <h1 className={s.tieuDe}>Chào mừng trở lại</h1>
          <form action={(f) => { setLoiNgoai(null); guiMatKhau(f); }}>
            <div className={s.oNhap}>
              <label className={s.dong}>
                <Icon name="mail" size={20} color="#6E84A2" />
                <input
                  name="dinh_danh"
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="Email hoặc tên đăng nhập"
                  value={dinhDanh}
                  onChange={(e) => setDinhDanh(e.target.value)}
                />
              </label>
              <label className={s.dong}>
                <Icon name="lock" size={20} color="#6E84A2" />
                <input
                  name="mat_khau"
                  type={hienMatKhau ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Mật khẩu"
                  value={matKhau}
                  onChange={(e) => setMatKhau(e.target.value)}
                />
                <button type="button" className={s.mat} onClick={() => setHienMatKhau((v) => !v)} aria-label={hienMatKhau ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  <Icon name={hienMatKhau ? "eye-off" : "eye"} size={22} color="#627999" />
                </button>
              </label>
            </div>
            <button type="button" className={`${s.lienKet} ${s.quen}`} onClick={() => setNhacQuen((v) => !v)}>
              Quên mật khẩu?
            </button>
            {nhacQuen ? (
              <p className={s.nhac}>
                Bạn hãy mở app TheraHOME, chọn Đăng nhập → Quên mật khẩu để nhận mã đặt lại qua email. Mật khẩu mới dùng được ngay ở đây.
              </p>
            ) : null}
            {loi ? <p className={s.loi} role="alert">{loi}</p> : null}
            <button type="submit" className={s.nutChinh} disabled={!coTheGui}>
              <span>Đăng nhập</span>
              {dangGui ? <i className={s.dangChay} aria-hidden /> : null}
            </button>
          </form>

          {googleClientId || appleServicesId ? (
            <>
              <div className={s.chia}>
                <i />
                <small>hoặc</small>
                <i />
              </div>
              <div className={s.mangXaHoi}>
                {appleServicesId ? (
                  <button type="button" className={s.nutTron} onClick={() => void apple()} disabled={ban} aria-label="Đăng nhập bằng Apple">
                    <AppleLogo />
                  </button>
                ) : null}
                {googleClientId ? (
                  <div className={s.nutTron} aria-label="Đăng nhập bằng Google">
                    <GoogleG />
                    <div ref={lopGoogle} className={s.lopGoogle} />
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          <div className={s.chuyen}>
            <span>Bạn mới biết đến TheraHOME?</span>
            <a className={s.lienKet} href={linkApp}>
              Tải app để tạo tài khoản
            </a>
          </div>
          <p className={s.phapLy}>
            Bằng việc tiếp tục, bạn đồng ý với{" "}
            <a className={s.lienKet} href="https://ad.therahomeai.com/terms">Điều khoản sử dụng</a> và{" "}
            <a className={s.lienKet} href="https://ad.therahomeai.com/privacy">Chính sách quyền riêng tư</a>.
          </p>
        </div>
      </div>
    </main>
  );
}
