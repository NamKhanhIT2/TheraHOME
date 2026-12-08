/**
 * The opening orb, as one Skia runtime effect (premultiplied output).
 *
 * It is the orb from the film the owner pointed at, read off it a frame at a
 * time. That orb is not a lit sphere. It is a translucent bubble: a soft band
 * of blue round a pale core, with one lobe of pink travelling round the band
 * and violet wherever the two meet. Five things make it look the way it
 * does, and each is one block below:
 *
 *  - the two edges are not equally soft. The outside falls away in about a
 *    tenth of the radius. The inside is a gradient that starts just inside
 *    the rim and runs down to the core, so a thick band is a long soft fade
 *    and a thin one a short one, with nothing to set;
 *  - the core is an oval lying across the pink, and it sits off toward the
 *    pink. The gradient is drawn round the core and not round the orb, which
 *    squeezes the pink into a crisp crescent and leaves the blue opposite it
 *    thick and hazy;
 *  - the density where the pink and the blue meet is its own value — the
 *    two seams are the darkest part of the bubble as it lands and of the
 *    ring it settles into, and the palest part of the breath between;
 *  - the core is not a hole. It is a shade paler than the page, and the
 *    band thins into that, which is where its pastel inside edge comes from;
 *  - it is colour thinned over the page, not light added to it, so on the
 *    splash's near-white field it composites with plain alpha.
 *
 * Nothing in here keeps time except a slow drift of the core's shape. How
 * thick the band is, how dense each colour is, where the pink is and how much
 * of the ring it takes all arrive as uniforms from `orbLife.ts`, and the
 * pigments come from `splashColors.orb`.
 *
 * The simplex noise is the one in `react-native-magic-orb` (MIT, Copyright
 * (c) 2026 Ungkarl). The noise-per-direction trick it is used for — sample by
 * the direction from the centre, not by the pixel, so an outline can wobble
 * without tearing — is how that library and React Bits' `Orb` draw their rims.
 */

export const NOISE = `
float3 hash33(float3 p3) {
  p3 = fract(p3 * float3(0.1031, 0.11369, 0.13787));
  p3 += dot(p3, p3.yxz + 19.19);
  return -1.0 + 2.0 * fract(float3(p3.x + p3.y, p3.x + p3.z, p3.y + p3.z) * p3.zyx);
}

float snoise3(float3 p) {
  const float K1 = 0.333333333;
  const float K2 = 0.166666667;
  float3 i = floor(p + (p.x + p.y + p.z) * K1);
  float3 d0 = p - (i - (i.x + i.y + i.z) * K2);
  float3 e = step(float3(0.0), d0 - d0.yzx);
  float3 i1 = e * (1.0 - e.zxy);
  float3 i2 = 1.0 - e.zxy * (1.0 - e);
  float3 d1 = d0 - (i1 - K2);
  float3 d2 = d0 - (i2 - K1);
  float3 d3 = d0 - 0.5;
  float4 h = max(0.6 - float4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), 0.0);
  float4 n = h * h * h * h * float4(dot(d0, hash33(i)), dot(d1, hash33(i + i1)),
                                    dot(d2, hash33(i + i2)), dot(d3, hash33(i + 1.0)));
  return dot(float4(31.316), n);
}
`;

/**
 * Uniforms, in declaration order:
 *  uRes     canvas size in points; the orb's radius is 0.30 of the short side
 *  uTime    seconds — only the slow drift reads it
 *  uFocus   0 = out of focus (the flood that opens the splash), 1 = sharp
 *  uHollow  how much of the middle is still clear while the flood closes in,
 *           in orb radii
 *  uBand    where the band has thinned to half, as a fraction of the way from
 *           the core's centre to the rim: 0.54 is the bubble it lands as, 0.8
 *           the thinnest hoop it breathes out to
 *  uLean    how far off-centre the core sits, toward the pink, in radii
 *  uInk     density, 0–1: of the blue (x) and of the pink (y) in the middle
 *           of each, and where the two meet (z)
 *  uLobe    x: where the middle of the pink is, radians clockwise from 12
 *           o'clock; y: half of the arc it takes, radians
 *  uBlue…   the pigments, and uCore, the colour of the pale middle
 */
export const ORB_SHADER = `
uniform float2 uRes;
uniform float uTime;
uniform float uFocus;
uniform float uHollow;
uniform float uBand;
uniform float uLean;
uniform float3 uInk;
uniform float2 uLobe;
uniform float3 uBlue;
uniform float3 uViolet;
uniform float3 uPink;
uniform float3 uCore;
${NOISE}
const float PI = 3.14159265;
const float TAU = 6.2831853;
// How much of the core's own colour lies over the page in the middle.
const float VEIL = 0.30;

half4 main(float2 fragCoord) {
  float unit = 0.30 * min(uRes.x, uRes.y);
  float2 uv = (fragCoord - 0.5 * uRes) / unit;
  float len = length(uv);
  if (len > 1.66) return half4(0.0);

  float focus = clamp(uFocus, 0.0, 1.0);
  float blur = 1.0 - focus;
  float2 dir = uv / max(len, 0.0001);

  // ── Outer edge: a tenth of a radius wide when sharp, half a radius as the
  // flood. The rim breathes by a hair so it is not a compass circle.
  float rim = 0.99 + 0.012 * focus * snoise3(float3(dir * 0.9, uTime * 0.45));
  float eo = mix(0.10, 0.45, blur);
  float outer = 1.0 - smoothstep(rim - eo, rim + eo, len);

  // ── The band is a gradient with its focus off-centre, the way a radial
  // gradient can have one: g runs from 0 at the core's centre to 1 at the
  // rim along every ray out of it. So where the core sits close to the rim
  // the whole fade is squeezed into a crescent, and opposite it has room.
  float at = uLobe.x;
  float behind = at - 0.2;
  float2 centre = uLean * focus * float2(sin(behind), -cos(behind));
  float2 q = uv - centre;
  float qlen = length(q);
  float2 qd = q / max(qlen, 0.0001);
  float along = dot(centre, qd);
  float toRim = sqrt(max(along * along - dot(centre, centre) + 1.0, 0.0)) - along;
  float g = qlen / toRim;

  // ── The core is an oval lying across the pink: the band is thick under
  // the pink and opposite it, and thin where the two colours meet. How oval
  // it is and which way it lies both drift, slowly — the one thing here that
  // keeps its own time — and now and then it is no oval at all. A squarish
  // one, so the thin stretches read as flats.
  float inner = min(uBand, 0.97);
  float thick = 1.0 - inner;
  float squash = (0.08 + 0.10 * snoise3(float3(1.9, uTime * 0.31, 7.3))) * focus;
  float ga = max(1.0 - thick * (1.0 + squash), 0.02);
  float gb = 1.0 - thick * (1.0 - squash);
  float tilt = at + 0.40 * focus * snoise3(float3(uTime * 0.23, 3.7, 1.3));
  float2 lie = float2(sin(tilt), -cos(tilt));
  float c1 = dot(qd, lie);
  float ka = c1 * c1 / (ga * ga);
  float kb = (1.0 - c1 * c1) / (gb * gb);
  float edge = mix(inversesqrt(ka + kb), inversesqrt(sqrt(ka * ka + kb * kb)), 0.5 * focus);

  // The fade runs from just inside the rim down toward the core, so its
  // width follows the band's: a bubble thins all the way in, a hoop has an
  // inside edge. As the flood it is simply half a radius of blur.
  float reach = clamp(0.87 / inner - 1.0, 0.12, 1.0);
  float fade = mix(reach * edge, 0.50, blur);
  edge = max(edge, uHollow);
  float body = smoothstep(edge - fade, edge + fade, g);

  // ── Colour: blue all the way round, one lobe of pink, violet between.
  // The angle leans with the radius, so the seam between them is a slight
  // spiral and not a spoke; and the seam ahead of the pink is tighter than
  // the one it trails.
  float th = atan(uv.x, -uv.y) + 0.25 * (len - 0.8)
           + 0.10 * focus * snoise3(float3(dir * 0.6, uTime * 0.30 + 53.0));
  float sd = mod(th - at + PI, TAU) - PI;
  float away = abs(sd);
  float seam = mix(0.90 - 0.15 * sin(sd), 1.10, blur);
  float w = 1.0 - smoothstep(uLobe.y - seam, uLobe.y + seam, away);
  w *= smoothstep(0.08, 0.50, len);
  float3 col = mix(mix(uBlue, uViolet, smoothstep(0.0, 0.55, w)), uPink, smoothstep(0.45, 1.0, w));

  // ── Density. Each colour has its own in the middle of its arc, and where
  // they meet is a third value, a bump centred just outside the lobe's edge.
  float baseBlue = uInk.x * (1.0 - 0.12 * focus * sin(sd));
  float base = mix(baseBlue, uInk.y, w);
  float d = away - uLobe.y - 0.26;
  float sig = d < 0.0 ? 0.56 : 0.365 - 0.085 * sin(sd);
  float bump = exp(-d * d / (2.0 * sig * sig));
  float dens = mix(base, uInk.z, bump * focus);

  // The core is not a hole. It is paler than the page it sits on, a cloud lit
  // from inside, and the band thins into that and not into the page — which
  // is where its pastel inside edge comes from. Only once in focus: as the
  // flood it would be a white haze over the whole screen.
  float band = body * dens;
  float veil = VEIL * focus * (1.0 - body) * (1.0 - band);
  return half4(outer * (col * band + uCore * veil), outer * (band + veil));
}
`;
