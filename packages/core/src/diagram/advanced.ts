// @yuika/core, D228: layout & statistik murni untuk chartKind baru
// (radar/histogram/box-plot/treemap/cohort/sankey/network). Dipisah dari
// model agar isomorphic + unit-testable di core; renderer web memanggil
// hasil layout (bukan menghitung sendiri) supaya preview = export tetap
// satu jalur kebenaran. Semua fungsi DETERMINISTIK: squarify + sankey
// murni algoritmik; network pakai PRNG ber-seed (seed dari hash konten
// graph) sehingga input sama → posisi sama di render manapun.
import type { DiagramNode } from "./model.js";

/** Chart node (tipis, untuk kenyamanan import). */
export type ChartNodeT = Extract<DiagramNode, { type: "chart" }>;

// ---------------------------------------------------------------------------
// Histogram + box-plot (statistik)
// ---------------------------------------------------------------------------

export interface HistBin {
  lo: number;
  hi: number;
  count: number;
}

/** Jumlah bin default deterministik: sqrt(n), clamp 3..12. */
export function defaultBinCount(n: number): number {
  return Math.max(3, Math.min(12, Math.ceil(Math.sqrt(Math.max(1, n)))));
}

/** Bin lebar-sama dari data mentah. Bin terakhir inklusif di hi. */
export function histogramBins(values: number[], bins: number): HistBin[] {
  const n = Math.max(1, Math.floor(bins));
  if (values.length === 0) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === max) return [{ lo: min, hi: max, count: values.length }];
  const w = (max - min) / n;
  const out: HistBin[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ lo: min + i * w, hi: i === n - 1 ? max : min + (i + 1) * w, count: 0 });
  }
  for (const v of values) {
    let idx = Math.floor((v - min) / w);
    if (idx < 0) idx = 0;
    if (idx >= n) idx = n - 1;
    out[idx]!.count += 1;
  }
  return out;
}

export interface BoxStats {
  q1: number;
  med: number;
  q3: number;
  /** whisker bawah/atas (data dalam fence, bukan min/max mentah). */
  lo: number;
  hi: number;
  /** nilai di luar fence 1.5*IQR. */
  outliers: number[];
}

function quantileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo] ?? 0;
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? 0;
  return a + (b - a) * (idx - lo);
}

/** Statistik box-plot standar: kuartil interpolasi linear, fence 1.5*IQR. */
export function boxStats(values: number[]): BoxStats {
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantileSorted(sorted, 0.25);
  const med = quantileSorted(sorted, 0.5);
  const q3 = quantileSorted(sorted, 0.75);
  const iqr = q3 - q1;
  const fenceLo = q1 - 1.5 * iqr;
  const fenceHi = q3 + 1.5 * iqr;
  const inliers = sorted.filter((v) => v >= fenceLo && v <= fenceHi);
  const outliers = sorted.filter((v) => v < fenceLo || v > fenceHi);
  return {
    q1,
    med,
    q3,
    lo: inliers.length > 0 ? inliers[0]! : q1,
    hi: inliers.length > 0 ? inliers[inliers.length - 1]! : q3,
    outliers,
  };
}

// ---------------------------------------------------------------------------
// Treemap (squarified, Bruls et al.)
// ---------------------------------------------------------------------------

export interface TreemapItem {
  label: string;
  value: number;
}

export interface TreemapRect {
  /** indeks item asli (sebelum sortir). */
  i: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Squarified treemap: rasio aspek selaras, deterministik (tie-break indeks). */
export function squarifyTreemap(items: TreemapItem[], w: number, h: number): TreemapRect[] {
  const rects: TreemapRect[] = new Array(items.length);
  const total = items.reduce((a, b) => a + b.value, 0);
  if (total <= 0 || w <= 0 || h <= 0 || items.length === 0) {
    items.forEach((_, i) => {
      rects[i] = { i, x: 0, y: 0, w: 0, h: 0 };
    });
    return rects;
  }
  const scale = (w * h) / total;
  const order = items
    .map((it, i) => ({ i, a: it.value * scale }))
    .filter((o) => o.a > 0)
    .sort((a, b) => b.a - a.a || a.i - b.i);
  let x = 0;
  let y = 0;
  let cw = w;
  let ch = h;
  let idx = 0;
  while (idx < order.length) {
    const t = Math.min(cw, ch); // tebal strip = sisi lebih pendek
    const horizontal = ch <= cw; // strip memanjang horizontal
    const worst = (rowArea: number[]): number => {
      const rowSum = rowArea.reduce((a, b) => a + b, 0);
      if (rowSum <= 0 || t <= 0) return Infinity;
      let worst = 0;
      for (const a of rowArea) {
        const side = a / t; // panjang item sepanjang strip
        const r = Math.max(side / t, t / side);
        if (r > worst) worst = r;
      }
      return worst;
    };
    const row: Array<{ i: number; a: number }> = [];
    let rowSum = 0;
    while (idx < order.length) {
      const next = order[idx]!;
      const cand = row.map((r) => r.a).concat(next.a);
      if (row.length === 0 || worst(cand) <= worst(row.map((r) => r.a))) {
        row.push(next);
        rowSum += next.a;
        idx++;
      } else {
        break;
      }
    }
    const L = rowSum / t;
    let off = 0;
    for (const r of row) {
      const len = r.a / t;
      if (horizontal) {
        rects[r.i] = { i: r.i, x: x + off, y, w: len, h: t };
      } else {
        rects[r.i] = { i: r.i, x, y: y + off, w: t, h: len };
      }
      off += len;
    }
    if (horizontal) {
      x += L;
      cw -= L;
    } else {
      y += L;
      ch -= L;
    }
  }
  // item bernilai 0/negatif (difilter schema, tapi jaga aman): rect kosong.
  for (let i = 0; i < items.length; i++) if (!rects[i]) rects[i] = { i, x: 0, y: 0, w: 0, h: 0 };
  return rects;
}

// ---------------------------------------------------------------------------
// Sankey (layered DAG: band node + ribbon link)
// ---------------------------------------------------------------------------

export interface SankeyNodeIn {
  label: string;
}

export interface SankeyLinkIn {
  from: number;
  to: number;
  value: number;
}

export interface SankeyLayout {
  /** band per node (koordinat lokal 0..w / 0..h). */
  nodes: Array<{ x: number; y: number; w: number; h: number; layer: number }>;
  /** ribbon: tepi sumber (x0,y0..y0+h0) → tepi target (x1,y1..y1+h1). */
  links: Array<{ x0: number; y0: number; h0: number; x1: number; y1: number; h1: number }>;
  columns: number;
}

/** Layer = jalur-terpanjang dari source (siklus ditoleransi: edge balik
 *  tidak menambah layer — aman dari relaksasi tak berujung). */
function sankeyLayers(nodes: number, links: SankeyLinkIn[]): number[] {
  const layer = new Array<number>(nodes).fill(0);
  const hasIn = new Array<boolean>(nodes).fill(false);
  for (const l of links) {
    if (l.from !== l.to) hasIn[l.to] = true;
  }
  for (let pass = 0; pass <= nodes; pass++) {
    let changed = false;
    for (const l of links) {
      if (l.from === l.to) continue;
      const want = layer[l.from]! + 1;
      if (want > layer[l.to]! && layer[l.from]! < nodes) {
        // penjaga siklus: hanya naik bila bukan kembali ke leluhur
        layer[l.to] = want;
        changed = true;
      }
    }
    if (!changed) break;
  }
  // node tanpa in-edge pasti layer 0
  for (let i = 0; i < nodes; i++) if (!hasIn[i]) layer[i] = 0;
  return layer;
}

/** Layout sankey kiri→kanan: kolom = layer, tinggi band ∝ magnitudo,
 *  skala global (kolom terpadat mengisi tinggi), offset link berurutan
 *  tanpa tumpang tindih. Deterministik murni. */
export function sankeyLayout(
  nodes: SankeyNodeIn[],
  links: SankeyLinkIn[],
  w: number,
  h: number,
  opts?: { nodeW?: number; gap?: number; pad?: number },
): SankeyLayout {
  const nodeW = opts?.nodeW ?? 12;
  const gap = opts?.gap ?? 10;
  const pad = opts?.pad ?? 4;
  const layer = sankeyLayers(nodes.length, links);
  const columns = Math.max(1, ...layer.map((l) => l + 1));
  const colW = columns > 1 ? (w - nodeW) / (columns - 1) : 0;

  const inSum = new Array<number>(nodes.length).fill(0);
  const outSum = new Array<number>(nodes.length).fill(0);
  for (const l of links) {
    if (l.from === l.to) continue;
    outSum[l.from]! += l.value;
    inSum[l.to]! += l.value;
  }
  const mag = nodes.map((_, i) => Math.max(inSum[i]!, outSum[i]!, 0.0001));
  const colSum = new Array<number>(columns).fill(0);
  nodes.forEach((_, i) => {
    colSum[layer[i]!]! += mag[i]!;
  });
  const maxColSum = Math.max(...colSum, 0.0001);
  const perCol = new Map<number, number[]>();
  nodes.forEach((_, i) => {
    const c = layer[i]!;
    const arr = perCol.get(c) ?? [];
    arr.push(i);
    perCol.set(c, arr);
  });
  let maxPerCol = 0;
  for (const arr of perCol.values()) maxPerCol = Math.max(maxPerCol, arr.length);
  const avail = Math.max(10, h - pad * 2 - Math.max(0, maxPerCol - 1) * gap);
  const scale = avail / maxColSum;

  const bands: Array<{ x: number; y: number; w: number; h: number; layer: number }> = nodes.map(() => ({
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    layer: 0,
  }));
  for (const [c, arr] of perCol) {
    let yy = pad;
    for (const i of arr) {
      const nh = Math.max(2, mag[i]! * scale);
      bands[i] = { x: c * colW, y: yy, w: nodeW, h: nh, layer: c };
      yy += nh + gap;
    }
  }
  // offset kursor link per node (sumber: kanan band; target: kiri band).
  const outOff = new Array<number>(nodes.length).fill(0);
  const inOff = new Array<number>(nodes.length).fill(0);
  const ribbons = links.map((l) => {
    const hs = l.value * scale;
    const ht = l.value * scale;
    const sb = bands[l.from]!;
    const tb = bands[l.to]!;
    const y0 = sb.y + outOff[l.from]!;
    const y1 = tb.y + inOff[l.to]!;
    outOff[l.from] = Math.min(outOff[l.from]! + hs, sb.h);
    inOff[l.to] = Math.min(inOff[l.to]! + ht, tb.h);
    return { x0: sb.x + sb.w, y0, h0: hs, x1: tb.x, y1, h1: ht };
  });
  return { nodes: bands, links: ribbons, columns };
}

// ---------------------------------------------------------------------------
// Network / force-directed (seeded, deterministik)
// ---------------------------------------------------------------------------

export interface NetworkNodeIn {
  label: string;
  size?: number;
}

export interface NetworkEdgeIn {
  a: number;
  b: number;
  weight?: number;
}

/** FNV-1a 32-bit → seed uint (deterministik dari konten string). */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Force-directed deterministik: mulberry32(seed), iterasi tetap (240),
 *  repulsi Coulomb + spring weight + gravitasi pusat, clamp margin.
 *  Input sama + seed sama → posisi identik (invariant preview = export). */
export function networkLayout(
  nodes: NetworkNodeIn[],
  edges: NetworkEdgeIn[],
  w: number,
  h: number,
  seed: number,
  opts?: { iterations?: number; margin?: number },
): Array<{ x: number; y: number }> {
  const n = nodes.length;
  const margin = opts?.margin ?? 28;
  if (n === 0) return [];
  if (n === 1) return [{ x: w / 2, y: h / 2 }];
  const rnd = mulberry32(seed || 1);
  const innerW = Math.max(10, w - margin * 2);
  const innerH = Math.max(10, h - margin * 2);
  const cx = w / 2;
  const cy = h / 2;
  const pos: Array<{ x: number; y: number; vx: number; vy: number }> = nodes.map((_, i) => {
    const ang = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const rr = Math.min(innerW, innerH) * (0.22 + rnd() * 0.14);
    return { x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr, vx: 0, vy: 0 };
  });
  const iterations = opts?.iterations ?? 240;
  const k = Math.sqrt((innerW * innerH) / Math.max(1, n)) * 0.6; // jarak ekuilibrium repulsi
  const maxW = Math.max(...edges.map((e) => e.weight ?? 1), 1);
  for (let it = 0; it < iterations; it++) {
    const dt = 1 / (1 + it * 0.02); // pendingin
    // repulsi
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const pi = pos[i]!;
        const pj = pos[j]!;
        let dx = pi.x - pj.x;
        let dy = pi.y - pj.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1e-6) {
          dx = 0.5;
          dy = 0.5;
          d2 = 0.5;
        }
        const f = (k * k) / d2;
        const d = Math.sqrt(d2);
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        pi.vx += fx * dt;
        pi.vy += fy * dt;
        pj.vx -= fx * dt;
        pj.vy -= fy * dt;
      }
    }
    // spring
    for (const e of edges) {
      const pi = pos[e.a]!;
      const pj = pos[e.b]!;
      if (!pi || !pj) continue;
      const wgt = (e.weight ?? 1) / maxW; // 0..1
      const rest = k * (1.6 - wgt); // edge berat → lebih pendek
      let dx = pj.x - pi.x;
      let dy = pj.y - pi.y;
      const d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy));
      const f = (d - rest) * 0.06;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      pi.vx += fx * dt;
      pi.vy += fy * dt;
      pj.vx -= fx * dt;
      pj.vy -= fy * dt;
    }
    // gravitasi + integrasi + damping
    for (const p of pos) {
      p.vx += (cx - p.x) * 0.002 * dt;
      p.vy += (cy - p.y) * 0.002 * dt;
      p.vx *= 0.85;
      p.vy *= 0.85;
      p.x += Math.max(-14, Math.min(14, p.vx)) * dt;
      p.y += Math.max(-14, Math.min(14, p.vy)) * dt;
      p.x = Math.max(margin, Math.min(w - margin, p.x));
      p.y = Math.max(margin, Math.min(h - margin, p.y));
    }
  }
  return pos.map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }));
}
