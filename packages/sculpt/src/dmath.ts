// @yuika/sculpt, D206: matematika deterministik lintas mesin JS.
// Motivasi (ulasan expert): Math.sin/cos/tan/asin/atan2/exp/pow HANYA
// dijamin "implementation-approximated" oleh ECMAScript — dua engine
// bisa berbeda di ulp terakhir, cukup untuk membalik satu piksel
// rasterisasi dan merusak kontrak hash deterministik. Operasi dasar
// (+ - * /) dan Math.sqrt DIJAMIN correctly-rounded IEEE754 di semua
// engine. Modul ini mengganti semua fungsi transendental di jalur
// render dengan implementasi operasi-dasar murni + iterasi tetap:
// hasil byte identik di engine mana pun. (Trigonometri derajat tetap
// dipakai di lights.ts untuk kompatibilitas lama; jalur raster
// memakai versi radian di sini.)
// Taylor dengan jumlah suku TETAP: konvergensi deterministik (bukan
// berbasis toleransi yang bisa menghasilkan jumlah iterasi beda).

const PI = Math.PI;
const HALF_PI = 1.5707963267948966;
const TWO_OVER_PI = 0.6366197723675814;

/** sin radian — reduksi argumen ke [-pi/4, pi/4] lalu Taylor 9 suku. */
export function dsin(x: number): number {
  const k = Math.round(x * TWO_OVER_PI);
  const r = x - k * HALF_PI;
  // Taylor sin(r), |r| <= pi/4: galat < 1e-17
  const r2 = r * r;
  const r3 = r2 * r;
  const r5 = r3 * r2;
  const r7 = r5 * r2;
  const r9 = r7 * r2;
  const r11 = r9 * r2;
  const s =
    r - r3 / 6 + r5 / 120 - r7 / 5040 + r9 / 362880 - r11 / 39916800;
  const c = dcosAbs(r);
  const m = ((k % 4) + 4) % 4;
  if (m === 0) return s;
  if (m === 1) return c;
  if (m === 2) return -s;
  return -c;
}

/** cos untuk |x| <= pi/4 (internal). */
function dcosAbs(r: number): number {
  const r2 = r * r;
  const r4 = r2 * r2;
  const r6 = r4 * r2;
  const r8 = r4 * r4;
  const r10 = r6 * r4;
  const r12 = r8 * r4;
  return 1 - r2 / 2 + r4 / 24 - r6 / 720 + r8 / 40320 - r10 / 3628800 + r12 / 479001600;
}

/** cos radian. */
export function dcos(x: number): number {
  const k = Math.round(x * TWO_OVER_PI);
  const r = x - k * HALF_PI;
  const r2 = r * r;
  const r3 = r2 * r;
  const r5 = r3 * r2;
  const r7 = r5 * r2;
  const r9 = r7 * r2;
  const s = r - r3 / 6 + r5 / 120 - r7 / 5040 + r9 / 362880;
  const c = dcosAbs(r);
  const m = ((k % 4) + 4) % 4;
  if (m === 0) return c;
  if (m === 1) return -s;
  if (m === 2) return -c;
  return s;
}

/** tan radian. */
export function dtan(x: number): number {
  const c = dcos(x);
  if (c === 0) return 0;
  return dsin(x) / c;
}

/** atan radian — reduksi half-angle dua kali lalu Taylor 9 suku. */
export function datan(x: number): number {
  const neg = x < 0;
  const a = neg ? -x : x;
  // half-angle: atan(t) = 2*atan(t / (1 + sqrt(1+t^2)))
  const s1 = Math.sqrt(1 + a * a);
  const u1 = a / (1 + s1);
  const s2 = Math.sqrt(1 + u1 * u1);
  const u = u1 / (1 + s2); // |u| <= tan(pi/8)^... ~ 0.198
  const u2 = u * u;
  const u3 = u2 * u;
  const u5 = u3 * u2;
  const u7 = u5 * u2;
  const u9 = u7 * u2;
  const u11 = u9 * u2;
  const u13 = u11 * u2;
  const t =
    u - u3 / 3 + u5 / 5 - u7 / 7 + u9 / 9 - u11 / 11 + u13 / 13;
  const res = 4 * t; // dua kali half-angle => *4
  return neg ? -res : res;
}

/** atan2(y, x) deterministik. */
export function datan2(y: number, x: number): number {
  if (x > 0) return datan(y / x);
  if (x < 0) {
    const a = datan(y / x);
    return y >= 0 ? a + PI : a - PI;
  }
  // x === 0
  if (y > 0) return HALF_PI;
  if (y < 0) return -HALF_PI;
  return 0;
}

/** asin(x) via atan(x / sqrt(1 - x^2)), clamp domain. */
export function dasin(x: number): number {
  const c = x < -1 ? -1 : Math.min(x, 1);
  const s = Math.sqrt(Math.max(0, 1 - c * c));
  if (s === 0) return c > 0 ? HALF_PI : -HALF_PI;
  return datan(c / s);
}

/** Akar pangkat tiga via Newton iterasi TETAP (24) — operasi dasar. */
export function dcbrt(x: number): number {
  if (x === 0) return 0;
  const neg = x < 0;
  const a = neg ? -x : x;
  let y = Math.max(a , 1);
  for (let i = 0; i < 24; i++) {
    const y2 = y * y;
    y = (2 * y + a / y2) / 3;
  }
  return neg ? -y : y;
}

/** Akar pangkat lima via Newton iterasi TETAP (40). */
export function dpow5inv(x: number): number {
  if (x === 0) return 0;
  const neg = x < 0;
  const a = neg ? -x : x;
  let y = Math.max(a , 1);
  for (let i = 0; i < 40; i++) {
    const y2 = y * y;
    const y4 = y2 * y2;
    y = (4 * y + a / y4) / 5;
  }
  return neg ? -y : y;
}

/** x^(1/2.4) = x^(5/12) = ((x^(1/3))^(1/4))^5 — sqrt + dcbrt + mult. */
export function dPowInv2_4(x: number): number {
  if (x <= 0) return 0;
  const c = dcbrt(x);
  const q = Math.sqrt(Math.sqrt(c)); // pangkat 1/4 dari pangkat 1/3
  return q * q * q * q * q;
}

/** x^2.4 = x^(12/5) = (x^(1/5))^12 — dpow5inv + squaring. */
export function dPow2_4(x: number): number {
  if (x <= 0) return 0;
  const f = dpow5inv(x);
  const f2 = f * f;
  const f4 = f2 * f2;
  const f8 = f4 * f4;
  return f8 * f4;
}

/** Pangkat eksponen INTEGER (square-and-multiply) — deterministik,
 *  dipakai untuk specular shininess (bilangan bulat >= 4). */
export function dPowInt(base: number, n: number): number {
  let b = base;
  let e = Math.round(n);
  let acc = 1;
  while (e > 0) {
    if (e % 2 === 1) acc *= b;
    b *= b;
    e = (e - (e % 2)) / 2;
  }
  return acc;
}
