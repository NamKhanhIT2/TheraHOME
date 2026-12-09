/* eslint-disable @next/next/no-img-element */
import { Icon } from "@/components/Icon";
import { MAU } from "./chung";

/* Ảnh tác giả + ảnh hồ sơ.
 * AnhTacGia = CommunityAvatar (src/components/CommunityAvatar.tsx): ảnh thật
 * nếu có, không thì chữ cái đầu trên màu cố định theo người; bài chính thức
 * dùng icon app bo 28%.
 * AnhHoSo = AvatarImg tone 'glass' (src/components/AvatarImg.tsx).
 * (09/12/2026) */

const BANG_MAU = ["#FFD9A0", "#BFEAD0", "#C9BEFF", "#FFC2C2", "#A8DBFF", "#E3C9FF"];

/** = avatarColorFor: băm id để một người luôn một màu. */
function mauCua(hat: string) {
  let h = 0;
  for (let i = 0; i < hat.length; i++) h = (h * 31 + hat.charCodeAt(i)) | 0;
  return BANG_MAU[Math.abs(h) % BANG_MAU.length];
}

export function AnhTacGia({ ten, id, anh, co, chinhThuc = false }: { ten: string; id?: string | null; anh?: string | null; co: number; chinhThuc?: boolean }) {
  if (chinhThuc) {
    return <img src="/cong-dong/icon.webp" alt="" width={co} height={co} className="shrink-0 object-cover" style={{ width: co, height: co, borderRadius: co * 0.28 }} />;
  }
  if (anh) {
    return <img src={anh} alt="" width={co} height={co} loading="lazy" className="shrink-0 rounded-full object-cover" style={{ width: co, height: co, background: MAU.noi }} />;
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-bold"
      style={{ width: co, height: co, background: mauCua(id ?? ten), fontSize: co * 0.4, color: "#000" }}
      aria-hidden
    >
      {ten.charAt(0)}
    </span>
  );
}

/** AvatarImg tone 'glass'. `sua` vẽ huy hiệu bút chì (màu primary của theme sáng, như app). */
export function AnhHoSo({ anh, co, sua = false }: { anh?: string | null; co: number; sua?: boolean }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: co, height: co }}>
      <span className="grid size-full place-items-center overflow-hidden rounded-full" style={{ background: MAU.noi }}>
        {anh ? <img src={anh} alt="" className="size-full object-cover" /> : <Icon name="user" size={co * 0.5} color={MAU.chuMo} />}
      </span>
      {sua ? (
        <span
          className="absolute right-0 bottom-0 grid place-items-center rounded-full border-2"
          style={{ width: co * 0.32, height: co * 0.32, background: "#007FD9", borderColor: MAU.bauTroi }}
        >
          <Icon name="pencil" size={co * 0.15} color="#fff" />
        </span>
      ) : null}
    </span>
  );
}
