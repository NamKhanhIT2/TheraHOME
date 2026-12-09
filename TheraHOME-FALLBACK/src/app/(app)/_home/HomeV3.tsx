"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { datNuoc, ghiDiemDau } from "@/app/hanh-dong";
import { datTamTrangMascot, nhacMascot, nhinVeMascot } from "@/components/MascotFace";
import { ArcGauge } from "@/components/home/ArcGauge";
import { GlassAppointmentCard } from "@/components/home/GlassAppointmentCard";
import { GlassArticleSection } from "@/components/home/GlassArticleCard";
import { GlassPainCard } from "@/components/home/GlassPainCard";
import { MetricCircle } from "@/components/home/MetricCircle";
import { PainScaleModal } from "@/components/home/PainScaleModal";
import { WaterDial } from "@/components/home/WaterDial";
import { G } from "@/components/home/mau";
import hs from "@/components/home/home.module.css";
import type { DuLieuHome } from "./lay-du-lieu";
import s from "./home-v3.module.css";

/* Home v3 trên web — dịch từ TheraHOME-APP/app/(tabs)/home.tsx.
 *
 * Ảnh toàn màn phía sau, hero (bốn chỉ số, cung tiến độ, "NGÀY n/N", nút Bắt
 * đầu) trôi chậm hơn nội dung và tan dần dưới lớp scrim, rồi chồng thẻ không
 * nền: biểu đồ khó chịu, uống nước, lịch hẹn, gợi ý. Header cố định ở trên,
 * thanh tab nổi (layout) ở dưới; nội dung tan theo mask ở cả hai mép.
 *
 * Mọi thứ gắn với cuộn chạy trong MỘT vòng requestAnimationFrame, kích bởi
 * một listener scroll passive: nó ghi transform/opacity thẳng vào DOM, không
 * qua state React — đúng tinh thần quy tắc 27 (Reanimated trên UI thread) của
 * app: cuộn không bao giờ làm render lại màn hình. (09/12/2026) */

const MUC_TIEU = 8;
const HERO_FADE = 520;
const HERO_SHIFT = 0.45;
const PHOTO_SHIFT = 0.25;
// Đường cong Reveal của thiết kế: tâm hàng ở 1.02 → 0.76 thì hiện, 0.34 → 0.10 thì ẩn.
const VAO_DAU = 1.02;
const VAO_CUOI = 0.76;
const RA_DAU = 0.34;
const RA_CUOI = 0.1;

const kep = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

type Hang = { el: HTMLElement; top: number; h: number; nhac: boolean; op: string; tf: string };

function viTriTrong(el: HTMLElement, goc: HTMLElement) {
  // offsetTop bỏ qua transform, nên đo được cả khi hàng đang nhấc/thu nhỏ.
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== goc) {
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return y;
}

export function HomeV3({ d }: { d: DuLieuHome }) {
  const router = useRouter();
  const cuonRef = useRef<HTMLDivElement>(null);
  const cotRef = useRef<HTMLDivElement>(null);
  const khungAnhRef = useRef<HTMLDivElement>(null);
  const anhNetRef = useRef<HTMLImageElement>(null);
  const anhMoRef = useRef<HTMLImageElement>(null);
  const phuToiRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const nenHeaderRef = useRef<HTMLDivElement>(null);
  const nuocRef = useRef<HTMLDivElement>(null);
  const [nuocDen, setNuocDen] = useState(false);

  /* ---------- nước: lạc quan, đổi ngay khung hình bấm (quy tắc 16) -------- */
  const [nuoc, setNuoc] = useState(d.nuoc);
  const dangGhi = useRef(0);
  useEffect(() => {
    // Chỉ nhận số từ máy chủ khi không còn lệnh nào đang đi, kẻo một lần
    // làm mới cũ kéo số lùi lại giữa hai cú bấm nhanh.
    if (dangGhi.current === 0) setNuoc(d.nuoc);
  }, [d.nuoc]);
  const datCoc = (n: number) => {
    const k = Math.max(0, Math.min(MUC_TIEU, n));
    if (k === nuoc) return;
    if (k > nuoc) nhacMascot(k >= MUC_TIEU ? "excited" : "pleased");
    setNuoc(k);
    dangGhi.current += 1;
    startTransition(async () => {
      try {
        await datNuoc(k);
      } finally {
        dangGhi.current -= 1;
      }
    });
  };

  /* ---------- mascot ----------------------------------------------------- */
  useEffect(() => {
    // Tâm trạng nền: khuya thì ngủ gật, xong lộ trình thì ăn mừng.
    const gio = new Date().getHours();
    datTamTrangMascot(gio >= 21 || gio < 5 ? "night" : d.daHetLoTrinh ? "celebrating" : "default");
    return () => datTamTrangMascot("default");
  }, [d.daHetLoTrinh]);
  useEffect(() => {
    // Mỗi phản ứng là một THAY ĐỔI, không phải trạng thái: giá trị đầu tiên
    // của phiên chỉ để làm mốc. App giữ mốc trong bộ nhớ vì tab Home không
    // bị gỡ; web gỡ trang khi chuyển tab nên mốc nằm ở sessionStorage.
    const so = (k: string, moi: number) => {
      const cu = sessionStorage.getItem(k);
      sessionStorage.setItem(k, String(moi));
      return cu != null && moi > Number(cu);
    };
    const xongThem = so("th-home-xong", d.soBuoiXong);
    const tinThem = so("th-home-chua-doc", d.chuaDoc);
    if (xongThem) nhacMascot("laugh");
    else if (tinThem) nhacMascot("surprise");
  }, [d.soBuoiXong, d.chuaDoc]);

  /* ---------- vòng cuộn -------------------------------------------------- */
  useEffect(() => {
    const cuon = cuonRef.current!;
    const cot = cotRef.current!;
    let hang: Hang[] = [];
    let nuocTop = 0;
    let raf = 0;
    let daDen = false;

    const do_ = () => {
      hang = Array.from(cot.querySelectorAll<HTMLElement>("[data-rv]")).map((el) => ({
        el,
        top: viTriTrong(el, cot),
        h: el.offsetHeight,
        nhac: el.dataset.rv === "1",
        op: "",
        tf: "",
      }));
      if (nuocRef.current) nuocTop = viTriTrong(nuocRef.current, cot);
    };

    const khung = () => {
      raf = 0;
      const sy = cuon.scrollTop;
      const vh = cuon.clientHeight;

      // Ảnh: mờ 1 → 0.15 ở 520 → 0 ở 832, trôi chậm 0.25; bản nét nhường bản mờ.
      const opAnh = sy <= HERO_FADE ? 1 - (0.85 * sy) / HERO_FADE : Math.max(0, 0.15 * (1 - (sy - HERO_FADE) / (HERO_FADE * 0.6)));
      if (khungAnhRef.current) {
        khungAnhRef.current.style.opacity = opAnh.toFixed(3);
        khungAnhRef.current.style.transform = `translate3d(0,${(Math.min(sy, 1000) * PHOTO_SHIFT).toFixed(1)}px,0)`;
      }
      const net = kep(1 - sy / (HERO_FADE * 0.55));
      if (anhNetRef.current) anhNetRef.current.style.opacity = net.toFixed(3);
      if (anhMoRef.current) anhMoRef.current.style.opacity = (1 - net).toFixed(3);
      if (phuToiRef.current) phuToiRef.current.style.opacity = (0.75 * kep(sy / HERO_FADE)).toFixed(3);
      if (nenHeaderRef.current) nenHeaderRef.current.style.opacity = kep(sy / (HERO_FADE * 0.42)).toFixed(3);
      if (heroRef.current) {
        heroRef.current.style.opacity = kep(1 - sy / (HERO_FADE / 1.15)).toFixed(3);
        heroRef.current.style.transform = `translate3d(0,${(Math.min(sy, 1000) * HERO_SHIFT).toFixed(1)}px,0) scale(${(1 - 0.06 * kep(sy / HERO_FADE)).toFixed(4)})`;
      }

      // Từng hàng theo tâm của nó (quy tắc 6). Ghi khi giá trị đổi thôi.
      for (const r of hang) {
        if (r.h <= 0) continue;
        const f = (r.top + r.h / 2 - sy) / vh;
        const vao = kep((VAO_DAU - f) / (VAO_DAU - VAO_CUOI));
        const ra = kep((f - RA_CUOI) / (RA_DAU - RA_CUOI));
        const k = Math.min(vao, ra);
        const op = k.toFixed(3);
        if (op !== r.op) {
          r.op = op;
          r.el.style.opacity = op;
        }
        if (r.nhac) {
          const ty = (1 - vao) * 36 - (1 - ra) * 24;
          const tf = k >= 1 ? "" : `translate3d(0,${ty.toFixed(1)}px,0) scale(${(0.94 + 0.06 * k).toFixed(4)})`;
          if (tf !== r.tf) {
            r.tf = tf;
            r.el.style.transform = tf;
          }
        }
      }

      // Ly nước dâng một lần, khi thẻ thật sự đã tới.
      if (!daDen && nuocTop > 0 && sy > nuocTop - vh * 0.72) {
        daDen = true;
        setNuocDen(true);
      }
    };
    const hen = () => {
      if (!raf) raf = requestAnimationFrame(khung);
    };

    do_();
    khung();
    cuon.addEventListener("scroll", hen, { passive: true });
    // Một thẻ phía trên lớn lên (biểu đồ hiện ra, ảnh tải xong) làm mọi hàng
    // dưới nó dời chỗ mà không hàng nào tự biết — đo lại cả loạt.
    const ro = new ResizeObserver(() => {
      do_();
      hen();
    });
    ro.observe(cot);
    ro.observe(cuon);
    const mo = new MutationObserver(() => {
      do_();
      hen();
    });
    mo.observe(cot, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      cuon.removeEventListener("scroll", hen);
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

  /* ---------- nút Bắt đầu + cổng chấm điểm ------------------------------- */
  const [hoiDau, setHoiDau] = useState(false);
  const [dangGui, setDangGui] = useState(false);
  const hero = d.hero;

  const chuNut = hero.loai === "ngay" && hero.daXong ? "Xem lại buổi hôm nay" : "Bắt đầu hôm nay";
  const noiDungNut = (
    <>
      <Icon name="play" size={14} color={G.navIconActive} strokeWidth={2} />
      <span className="text-[16px] font-semibold leading-[23px] text-white">{chuNut}</span>
    </>
  );
  const lopNut = `${hs.nutNeu} ${hs.bam} inline-flex items-center gap-[8px] rounded-full px-[24px] py-[13px]`;

  return (
    <div className={`${s.goc} ${hs.hero}`} onPointerDownCapture={(e) => nhinVeMascot(e.clientX, e.clientY)}>
      {/* Trời 5 chặng, rồi ảnh (nét + mờ), lớp scrim, lớp tối dần theo cuộn. */}
      <div className="troi-home fixed inset-0" aria-hidden />
      <div ref={khungAnhRef} className={s.khungAnh} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={anhNetRef} src="/home/hero.webp" alt="" className={s.anh} fetchPriority="high" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={anhMoRef} src="/home/hero-blur.webp" alt="" className={`${s.anh} ${s.anhMo}`} style={{ opacity: 0 }} />
      </div>
      <div className={s.phuAnh} aria-hidden />
      <div ref={phuToiRef} className={s.phuToi} aria-hidden />

      <div ref={cuonRef} className={s.cuon}>
        <div ref={cotRef} className={s.cot}>
          <div style={{ height: "var(--hdr)" }} />

          <div ref={heroRef} className={s.hero}>
            <div className={s.chiSo}>
              <MetricCircle icon="activity" value={d.mucDau} label="Mức đau" />
              <MetricCircle icon="layers" value={d.giaiDoan} label="Giai đoạn" />
              {/* Cố định theo ý chủ (23/10): chưa có gì ghi thời lượng buổi tập. */}
              <MetricCircle icon="timer" value="30p" label="Luyện tập" />
              <MetricCircle
                icon="droplet"
                value={`${nuoc}/${MUC_TIEU}`}
                label="Uống nước"
                onClick={() => {
                  if (nuoc < MUC_TIEU) datCoc(nuoc + 1);
                }}
              />
            </div>

            <div className={s.cung}>
              <ArcGauge value={d.gaugeGiaTri} max={d.gaugeToiDa} />
            </div>

            <div className={s.chu}>
              {hero.loai === "sap-co" ? (
                <>
                  <h1 className="text-center text-[18px] font-semibold leading-[24px] text-white">
                    Lộ trình {hero.tenSanPham} đang được hoàn thiện
                  </h1>
                  <p className="mt-[20px] text-center text-[16px] leading-[23px]" style={{ color: G.textSoft }}>
                    Chúng tôi sẽ thông báo ngay khi video bài tập sẵn sàng. Cảm ơn bạn đã kiên nhẫn!
                  </p>
                </>
              ) : (
                <>
                  <h1 className={s.dongNgay} aria-label={`Ngày ${hero.ngaySo} trên ${hero.tongNgay}`}>
                    <span className="mr-[4px] justify-self-end text-[18px] font-medium leading-[24px] tracking-[1.5px]" style={{ color: G.textSoft }}>
                      NGÀY
                    </span>
                    <span className={`${hs.so} text-[72px] font-extralight leading-[78px] tracking-[-2px] text-white`}>{hero.ngaySo}</span>
                    <span className={`${hs.so} justify-self-start text-[30px] font-extralight leading-[36px]`} style={{ color: G.textMuted }}>
                      /{hero.tongNgay}
                    </span>
                  </h1>
                  <p className="mt-[20px] text-center text-[16px] leading-[23px]" style={{ color: G.textSoft }}>
                    TheraHOME đồng hành cùng bạn để chủ động chăm sóc bản thân mỗi ngày ngay tại nhà!
                  </p>
                  <div className="mt-[22px] flex justify-center">
                    {hero.daChamDau ? (
                      <Link href={`/ngay/${hero.dayId}`} className={lopNut}>
                        {noiDungNut}
                      </Link>
                    ) : (
                      <button type="button" onClick={() => setHoiDau(true)} className={lopNut}>
                        {noiDungNut}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className={s.the}>
            <GlassPainCard data={d.diemDau} />
            <div ref={nuocRef}>
              <WaterDial cups={nuoc} goal={MUC_TIEU} active={nuocDen} onSet={datCoc} />
            </div>
            {/* GlassHealthCard (Apple Health) tự ẩn ở nơi không có HealthKit
                (quy tắc 18b) — trình duyệt là một nơi như thế. UpgradeCard tự ẩn
                khi không có gói trả phí nào đang bán; IAP đang tắt. */}
            <GlassAppointmentCard hen={d.hen} />
            <GlassArticleSection bai={d.bai} />
          </div>
        </div>
      </div>

      {/* Dải tối sau header: không có lúc nghỉ, đậm dần khi hero rời đi. */}
      <div ref={nenHeaderRef} className={s.nenHeader} aria-hidden />
      <header className={s.header}>
        <div
          className="mx-auto flex max-w-[34rem] items-center justify-between gap-[12px] px-[18px] pb-[14px]"
          style={{ paddingTop: "calc(env(safe-area-inset-top) + 8px)" }}
        >
          <Link href="/ho-so" aria-label="Hồ sơ" className={`${hs.noi} grid size-[50px] shrink-0 place-items-center rounded-full`}>
            <span className="grid size-[42px] place-items-center overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
              {d.anhDaiDien ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.anhDaiDien} alt="" className="size-full object-cover" />
              ) : (
                <Icon name="user" size={21} color={G.textMuted} />
              )}
            </span>
          </Link>
          <p className={`${hs.motDong} min-w-0 flex-1 text-center text-[21px] font-normal leading-[26px] tracking-[2.5px] text-white`}>{d.tenThietBi}</p>
          <Link href="/thong-bao" aria-label="Thông báo" className={`${hs.noi} relative grid size-[50px] shrink-0 place-items-center rounded-full`}>
            <Icon name="bell" size={21} color="#fff" />
            {d.chuaDoc > 0 && (
              // Con số, không phải chấm; quá 9 thì "9+".
              <span
                className="absolute -right-[3px] -top-[3px] grid h-[18px] min-w-[18px] place-items-center rounded-[9px] px-[4px] text-[11px] font-bold leading-[14px] text-white"
                style={{ background: G.badge }}
              >
                {d.chuaDoc > 9 ? "9+" : d.chuaDoc}
              </span>
            )}
          </Link>
        </div>
      </header>

      {hoiDau && hero.loai === "ngay" && (
        <PainScaleModal
          ngay={hero.ngaySo}
          dangGui={dangGui}
          onHuy={() => setHoiDau(false)}
          onXong={async (v) => {
            if (dangGui) return;
            setDangGui(true);
            try {
              await ghiDiemDau(hero.upId, hero.dayId, v);
            } catch {
              // Ghi hỏng (mất mạng…) vẫn mở ngày, không nhốt khách trong hộp thoại.
            }
            router.push(`/ngay/${hero.dayId}`);
          }}
        />
      )}
    </div>
  );
}
