/* Bảng màu Home v3 — chép từ homeGlassColors, painScaleColors và painColor
 * trong TheraHOME-APP/src/theme/colors.ts. Chỉ những màu Home dùng.
 * (09/12/2026) */
export const G = {
  text: "#FFFFFF",
  textSoft: "rgba(255,255,255,0.85)",
  textMuted: "rgba(255,255,255,0.65)",
  textFaint: "rgba(255,255,255,0.55)",
  hairline: "rgba(255,255,255,0.12)",
  surfaceInset: "rgba(255,255,255,0.12)",
  surfaceAction: "rgba(255,255,255,0.16)",
  surfaceNavActive: "#091118",
  link: "#8FD8F0",
  accent: "#5FB8F5",
  accentStrong: "#3AA0F0",
  badge: "#FF6B6B",
  navIconActive: "#55BDF5",
  gaugeTrack: "rgba(255,255,255,0.22)",
  gridLine: "rgba(255,255,255,0.14)",
  gridLineFaint: "rgba(255,255,255,0.08)",
  axis: "rgba(255,255,255,0.7)",
  scrim: "#060D18",
  scrimTop: "#144664",
  scrimMid: "#081422",
  menu: "#1C1A26",
  dialBlue: "#1E90FF",
  dialBlueLight: "#5CB3FF",
  dialBlueDeep: "#0A74E6",
  dialMetalHi: "#F4F7F9",
  dialMetalMid: "#878F97",
  dialMetalLo: "#23282E",
} as const;

export const painScaleColors = { low: "#3153FF", mid: "#91259F", high: "#EF2A5C" } as const;

const BUOC_DAU = [
  "#17287D",
  "#1F36A9",
  "#2845D6",
  painScaleColors.low,
  "#4632B2",
  "#5B2FBB",
  "#742BB6",
  painScaleColors.mid,
  "#B22472",
  "#D12661",
  painScaleColors.high,
] as const;

export function painColor(v: number): string {
  return BUOC_DAU[Math.round(Math.max(0, Math.min(10, v)))];
}
