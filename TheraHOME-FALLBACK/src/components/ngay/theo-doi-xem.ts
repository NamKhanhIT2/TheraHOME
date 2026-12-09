/* Đếm phần bài Mux đã xem thật, theo lát 10 giây. Dịch nguyên từ
 * TheraHOME-APP/src/lib/lessonWatch.ts — số học thuần, không React, không
 * mạng. Đổi luật bên app thì đổi ở đây theo. (09/12/2026) */

/** Khớp `* 10` trong public.record_day_video_watch. */
export const GIAY_MOI_LAT = 10;

/** Ngày Mux tính là xong sau 5 phút xem (public.lesson_required_watch_sec). */
export const XEM_TOI_THIEU = 300;

/** 5 phút, hoặc 90% bài ngắn hơn thế. */
export function canXem(thoiLuong: number): number {
  if (!Number.isFinite(thoiLuong) || thoiLuong <= 0) return XEM_TOI_THIEU;
  return Math.min(XEM_TOI_THIEU, Math.ceil(thoiLuong * 0.9));
}

// Một lát tính khi đã phát quá nửa: tính ngay giây đầu thì kéo thanh tua
// cũng được cộng 10 giây; đòi đủ 10 thì mất mọi lát mà cú tua rơi giữa chừng.
const TOI_THIEU_TRONG_LAT = 5;

// Hai lần đọc đồng hồ cách nhau hơn mức này không phải do phát: đó là tua
// (hoặc máy ngủ). Đủ rộng cho tốc độ 2× với bộ hẹn giờ trễ.
const BUOC_TOI_DA = 3;

export type BoDem = {
  tick(luc: number, dangPhat: boolean): void;
  layMoi(): number[];
  traLai(lat: number[]): void;
  gieo(lat: number[]): void;
  daXem(): number;
};

export function taoBoDem(): BoDem {
  const dangDo = new Map<number, number>();
  const xong = new Set<number>();
  let moi: number[] = [];
  let truoc: number | null = null;

  return {
    tick(luc, dangPhat) {
      if (!Number.isFinite(luc) || luc < 0) return;
      if (!dangPhat) {
        // Quên lần đọc trước để "dừng rồi tua" không bị tính là đã xem.
        truoc = null;
        return;
      }
      const buoc = truoc == null ? 0 : luc - truoc;
      truoc = luc;
      if (buoc <= 0 || buoc > BUOC_TOI_DA) return;
      const lat = Math.floor(luc / GIAY_MOI_LAT);
      if (xong.has(lat)) return;
      const tong = (dangDo.get(lat) ?? 0) + buoc;
      if (tong >= TOI_THIEU_TRONG_LAT) {
        xong.add(lat);
        dangDo.delete(lat);
        moi.push(lat);
      } else {
        dangDo.set(lat, tong);
      }
    },
    layMoi() {
      const ra = moi;
      moi = [];
      return ra;
    },
    traLai(lat) {
      moi = lat.concat(moi);
    },
    gieo(lat) {
      for (const b of lat) {
        if (Number.isInteger(b) && b >= 0) {
          xong.add(b);
          dangDo.delete(b);
        }
      }
    },
    daXem() {
      return xong.size * GIAY_MOI_LAT;
    },
  };
}

/** Chỗ phát tiếp, giây. Dưới 15 giây thì xem lại từ đầu; dừng trong 30 giây
 * cuối là đã xem xong, đưa về khung cuối trông như video không chạy. */
export function viTriTiepTuc(viTri: number, thoiLuong: number): number {
  if (!Number.isFinite(viTri) || !Number.isFinite(thoiLuong)) return 0;
  if (viTri < 15) return 0;
  if (thoiLuong > 0 && viTri > thoiLuong - 30) return 0;
  return Math.floor(viTri);
}

export const luongMux = (id: string) => `https://stream.mux.com/${id}.m3u8`;
export const anhMux = (id: string) => `https://image.mux.com/${id}/thumbnail.jpg?time=3&width=960`;

/** 125 → "2:05" (formatClock của màn Ngày). */
export function dongHo(giay: number): string {
  const s = Math.max(0, Math.floor(giay));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
