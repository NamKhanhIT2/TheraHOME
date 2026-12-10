/** Giải mã `gcm1$<iv>$<bản mã>` do src/lib/bao-mat.ts → maHoa() tạo. */
function tuBase64url(s) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function giaiMa(daMa, khoaB64) {
  const [loai, iv, ma] = String(daMa).split("$");
  if (loai !== "gcm1" || !iv || !ma) throw new Error("bản mã không đúng dạng");
  const khoa = await crypto.subtle.importKey("raw", tuBase64url(khoaB64), "AES-GCM", false, ["decrypt"]);
  const ro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: tuBase64url(iv) }, khoa, tuBase64url(ma));
  return new TextDecoder().decode(ro);
}
