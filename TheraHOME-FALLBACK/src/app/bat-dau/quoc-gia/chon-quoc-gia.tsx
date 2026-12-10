"use client";

import { useState, useTransition } from "react";
import { chonQuocGia } from "../hanh-dong";
import { QUOC_GIA } from "../cau-hoi";
import d from "../../dang-nhap/dang-nhap.module.css";
import s from "../bat-dau.module.css";

/* Chọn quốc gia, theo app/(onboarding)/country.tsx: chọn rồi xác nhận, vì
 * sau đó chỉ CSKH đổi được (trigger khoá country trên Supabase). (10/12/2026) */
export function ChonQuocGia() {
  const [chon, setChon] = useState<string | null>(null);
  const [xacNhan, setXacNhan] = useState(false);
  const [dangGui, batDau] = useTransition();
  const qg = QUOC_GIA.find((q) => q.option === chon);

  return (
    <main className={d.man}>
      <div className={d.cuon}>
        <div className={d.the}>
          {!xacNhan ? (
            <>
              <h1 className={d.tieuDe}>Bạn thuộc quốc gia nào?</h1>
              <p className={s.phu}>Lựa chọn này thiết lập ngôn ngữ ban đầu và nội dung phù hợp với khu vực của bạn.</p>
              <div className={s.lua}>
                {QUOC_GIA.map((q) => (
                  <button key={q.option} type="button" className={s.chon} aria-pressed={chon === q.option} onClick={() => setChon(q.option)}>
                    <span className={s.co} aria-hidden>
                      {q.co}
                    </span>
                    {q.nhan}
                  </button>
                ))}
              </div>
              <button type="button" className={d.nutChinh} disabled={!chon} onClick={() => setXacNhan(true)}>
                <span>Tiếp tục</span>
              </button>
            </>
          ) : (
            <>
              <h1 className={d.tieuDe}>Xác nhận khu vực</h1>
              <p className={s.phu}>
                Bạn chọn <b>{qg?.nhan}</b>. Sau bước này, muốn đổi khu vực bạn cần liên hệ TheraHOME.
              </p>
              <button type="button" className={d.nutChinh} disabled={dangGui} onClick={() => batDau(() => chonQuocGia(chon ?? ""))}>
                <span>Xác nhận</span>
                {dangGui ? <i className={d.dangChay} aria-hidden /> : null}
              </button>
              <div className={s.duoi}>
                <button type="button" className={s.nutPhu} onClick={() => setXacNhan(false)}>
                  ← Chọn lại
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
