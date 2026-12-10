"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { dangXuat } from "../dang-nhap/hanh-dong";
import { xongCauHoi } from "./hanh-dong";
import { CAU_HOI } from "./cau-hoi";
import d from "../dang-nhap/dang-nhap.module.css";
import s from "./bat-dau.module.css";

/* 8 câu hỏi rồi màn "lộ trình sẵn sàng", theo app/(onboarding)/questions.tsx
 * và consent.tsx. Câu trả lời giữ trên trình duyệt; chỉ hai câu app lưu lên
 * máy chủ (mục tiêu, vùng ưu tiên) được gửi đi. (10/12/2026) */
export function CacCauHoi() {
  const [buoc, setBuoc] = useState(0);
  const [traLoi, setTraLoi] = useState<Record<string, string | string[]>>({});
  const [dangGui, batDau] = useTransition();
  const tong = CAU_HOI.length;
  const q = CAU_HOI[buoc];

  function chon(o: string) {
    if (!q) return;
    if (q.multi) {
      const cu = (traLoi[q.key] as string[] | undefined) ?? [];
      setTraLoi({ ...traLoi, [q.key]: cu.includes(o) ? cu.filter((x) => x !== o) : [...cu, o] });
    } else {
      setTraLoi({ ...traLoi, [q.key]: o });
      setTimeout(() => setBuoc((b) => b + 1), 180);
    }
  }

  const daChon = (o: string) => {
    const v = q ? traLoi[q.key] : undefined;
    return Array.isArray(v) ? v.includes(o) : v === o;
  };
  const coTheTiep = q ? (q.multi ? ((traLoi[q.key] as string[] | undefined)?.length ?? 0) > 0 : !!traLoi[q.key]) : true;

  return (
    <main className={d.man}>
      <div className={d.cuon}>
        <div className={d.the}>
          <div className={s.tienDo} aria-hidden>
            {CAU_HOI.map((c, i) => (
              <i key={c.key} className={i < buoc || !q ? s.xong : undefined} />
            ))}
          </div>

          {q ? (
            <>
              <h1 className={d.tieuDe}>{q.title}</h1>
              {q.subtitle ? <p className={s.phu}>{q.subtitle}</p> : null}
              {q.multi ? <p className={s.phu}>Có thể chọn nhiều đáp án.</p> : null}
              <div className={s.lua}>
                {q.options.map((o) => (
                  <button key={o} type="button" className={s.chon} aria-pressed={daChon(o)} onClick={() => chon(o)}>
                    <span className={s.dau}>{daChon(o) ? <Icon name="check" size={14} color="#fff" /> : null}</span>
                    {o}
                  </button>
                ))}
              </div>
              {q.multi ? (
                <button type="button" className={d.nutChinh} disabled={!coTheTiep} onClick={() => setBuoc(buoc + 1)}>
                  <span>Tiếp tục</span>
                </button>
              ) : null}
              <div className={s.duoi}>
                {buoc > 0 ? (
                  <button type="button" className={s.nutPhu} onClick={() => setBuoc(buoc - 1)}>
                    ← Quay lại
                  </button>
                ) : (
                  <button type="button" className={s.nutPhu} onClick={() => void dangXuat()}>
                    Đăng xuất
                  </button>
                )}
                <small>
                  {buoc + 1}/{tong}
                </small>
              </div>
            </>
          ) : (
            <>
              <h1 className={d.tieuDe}>Lộ trình của bạn đã sẵn sàng</h1>
              <p className={s.phu}>
                TheraHOME sẽ gợi ý bài tập theo mục tiêu &quot;{String(traLoi.goal_main ?? "")}&quot; và vùng &quot;
                {String(traLoi.priority_zone ?? "")}&quot; bạn vừa chọn.
              </p>
              <p className={s.ghiChu}>
                Nội dung trong TheraHOME mang tính hướng dẫn chăm sóc tại nhà, không thay thế chẩn đoán hay điều trị của bác sĩ. Nếu
                đau tăng, tê lan hoặc yếu tay chân, hãy dừng tập và đi khám.
              </p>
              <button
                type="button"
                className={d.nutChinh}
                disabled={dangGui}
                onClick={() => batDau(() => xongCauHoi(traLoi))}
              >
                <span>Nhận lộ trình của tôi</span>
                {dangGui ? <i className={d.dangChay} aria-hidden /> : null}
              </button>
              <div className={s.duoi}>
                <button type="button" className={s.nutPhu} onClick={() => setBuoc(tong - 1)}>
                  ← Quay lại
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
