"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { dangKy, type KetQuaDangKy } from "./hanh-dong";
import s from "../dang-nhap/dang-nhap.module.css";

/* Màn tạo tài khoản, theo CreateAccountForm của app: email, mật khẩu, nhập
 * lại mật khẩu. Không có bước nhập mã email — xem hanh-dong.ts. (10/12/2026) */

function hopLe(m: string) {
  return m.length >= 8 && /\p{L}/u.test(m) && /\d/.test(m) && /[^\p{L}\d\s]/u.test(m);
}

export function FormDangKy() {
  const [kq, gui, dangGui] = useActionState<KetQuaDangKy, FormData>(dangKy, undefined);
  const [email, setEmail] = useState("");
  const [matKhau, setMatKhau] = useState("");
  const [nhapLai, setNhapLai] = useState("");
  const [hien, setHien] = useState(false);

  const yeu = !!matKhau && !hopLe(matKhau);
  const lech = !!nhapLai && nhapLai !== matKhau;
  const coTheGui = !!email.trim() && hopLe(matKhau) && nhapLai === matKhau && !dangGui;

  return (
    <main className={s.man}>
      <div className={s.cuon}>
        <div className={s.thuongHieu}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brandmark.webp" alt="" className={s.logo} />
          <div className={s.tenHieu}>
            Thera<span>HOME</span>
          </div>
        </div>

        <div className={s.the}>
          <h1 className={s.tieuDe}>Tạo tài khoản</h1>
          <form action={gui}>
            <div className={s.oNhap}>
              <label className={s.dong}>
                <Icon name="mail" size={20} color="#6E84A2" />
                <input
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className={s.dong}>
                <Icon name="lock" size={20} color="#6E84A2" />
                <input
                  name="mat_khau"
                  type={hien ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Mật khẩu"
                  value={matKhau}
                  onChange={(e) => setMatKhau(e.target.value)}
                />
                <button type="button" className={s.mat} onClick={() => setHien((v) => !v)} aria-label={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  <Icon name={hien ? "eye-off" : "eye"} size={22} color="#627999" />
                </button>
              </label>
              <label className={s.dong}>
                <Icon name="lock" size={20} color="#6E84A2" />
                <input
                  name="nhap_lai"
                  type={hien ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                  value={nhapLai}
                  onChange={(e) => setNhapLai(e.target.value)}
                />
              </label>
            </div>
            <p className={s.nhac}>
              {yeu
                ? "Mật khẩu cần ít nhất 8 ký tự, gồm chữ, số và ký tự đặc biệt."
                : lech
                  ? "Hai mật khẩu chưa giống nhau."
                  : "Dùng email và mật khẩu này để đăng nhập cả web lẫn app TheraHOME."}
            </p>
            {kq?.loi ? <p className={s.loi} role="alert">{kq.loi}</p> : null}
            <button type="submit" className={s.nutChinh} disabled={!coTheGui}>
              <span>Tạo tài khoản</span>
              {dangGui ? <i className={s.dangChay} aria-hidden /> : null}
            </button>
          </form>

          <div className={s.chuyen}>
            <span>Đã có tài khoản?</span>
            <Link className={s.lienKet} href="/dang-nhap">
              Đăng nhập
            </Link>
          </div>
          <p className={s.phapLy}>
            Bằng việc tạo tài khoản, bạn đồng ý với{" "}
            <a className={s.lienKet} href="https://ad.therahomeai.com/terms">Điều khoản sử dụng</a> và{" "}
            <a className={s.lienKet} href="https://ad.therahomeai.com/privacy">Chính sách quyền riêng tư</a>.
          </p>
        </div>
      </div>
    </main>
  );
}
