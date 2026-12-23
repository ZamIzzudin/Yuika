// D231: test geo map chartKind — model (validasi), geo.ts (proyeksi,
// radius sqrt, label flip, determinisme), layout default, lint.
// Murni, tanpa fs/network.
import { describe, expect, it } from "vitest";
import { GEO_SILHOUETTE, geoLayout, geoMapRect, geoProject } from "../diagram/geo.js";
import { diagramLint, parseDiagramDoc, prepareDiagramDoc } from "../diagram/index.js";

function baseDoc(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: "yui-diagram",
    version: 2,
    title: "T",
    size: { w: 400, h: 300 },
    nodes: [{ id: "n1", type: "chart", x: 10, y: 10, w: 380, h: 260, ...over }],
    edges: [],
  };
}

const geoPoints = [
  { label: "Jakarta", lat: -6.2, lon: 106.8, value: 120 },
  { label: "Tokyo", lat: 35.7, lon: 139.7, value: 40 },
  { label: "Berlin", lat: 52.5, lon: 13.4, value: 90 },
  { label: "Lima", lat: -12, lon: -77, value: 10 },
];

// ── model ────────────────────────────────────────────────────────────────

describe("D231 model: chartKind geo", () => {
  it("parse valid (points + value opsional)", () => {
    const r = parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: geoPoints } })));
    expect(r.ok).toBe(true);
  });

  it("tanpa geo → error superRefine", () => {
    const r = parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: "geo" })));
    expect(r.ok).toBe(false);
  });

  it("lat di luar -85..85 / lon di luar ±180 → error", () => {
    const r1 = parseDiagramDoc(
      JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: [{ label: "x", lat: 89, lon: 0 }] } })),
    );
    expect(r1.ok).toBe(false);
    const r2 = parseDiagramDoc(
      JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: [{ label: "x", lat: 0, lon: 181 }] } })),
    );
    expect(r2.ok).toBe(false);
  });

  it("points kosong → error schema; >40 → error schema", () => {
    const r1 = parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: [] } })));
    expect(r1.ok).toBe(false);
    const many = Array.from({ length: 41 }, (_, i) => ({ label: `p${i}`, lat: 0, lon: 0 }));
    const r2 = parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: many } })));
    expect(r2.ok).toBe(false);
  });

  it("label kosong → error schema", () => {
    const r = parseDiagramDoc(
      JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: [{ label: "", lat: 0, lon: 0 }] } })),
    );
    expect(r.ok).toBe(false);
  });
});

// ── geo.ts: proyeksi + layout ────────────────────────────────────────────

describe("D231 geoProject + geoMapRect", () => {
  it("equirect: kutub/pinggir → sudut rect (2:1 letterbox)", () => {
    const rect = geoMapRect(480, 240); // aspek pas 2:1 → penuh
    expect(rect).toEqual({ x: 0, y: 0, w: 480, h: 240 });
    expect(geoProject(90, -180, rect)).toEqual({ x: 0, y: 0 });
    expect(geoProject(-90, 180, rect)).toEqual({ x: 480, y: 240 });
    expect(geoProject(0, 0, rect)).toEqual({ x: 240, y: 120 });
  });

  it("letterbox: panel 1:1 → peta 2:1 ter-center horizontal", () => {
    const rect = geoMapRect(200, 200);
    expect(rect.w).toBe(200);
    expect(rect.h).toBe(100);
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(50);
  });
});

describe("D231 geoLayout", () => {
  it("radius sqrt-scaled: value maksimum → r terbesar; tanpa value → r seragam", () => {
    const lay = geoLayout(geoPoints, 480, 240);
    expect(lay.hasValues).toBe(true);
    expect(lay.maxAbs).toBe(120);
    const radii = lay.markers.map((m) => m.r);
    // Jakarta (120) terbesar, Lima (10) terkecil.
    expect(radii[0]).toBe(10);
    expect(radii[3]).toBeCloseTo(3 + Math.sqrt(10 / 120) * 7, 6);
    const lay2 = geoLayout(geoPoints.map((p) => ({ label: p.label, lat: p.lat, lon: p.lon })), 480, 240);
    expect(lay2.hasValues).toBe(false);
    expect(new Set(lay2.markers.map((m) => m.r)).size).toBe(1);
  });

  it("labelBelow hanya untuk marker dekat tepi atas peta", () => {
    const lay = geoLayout([{ label: "utara", lat: 80, lon: 0 }, { label: "tengah", lat: 0, lon: 0 }], 480, 240);
    expect(lay.markers[0]!.labelBelow).toBe(true);
    expect(lay.markers[1]!.labelBelow).toBe(false);
  });

  it("deterministik: input sama → layout byte-identik", () => {
    const a = geoLayout(geoPoints, 480, 240);
    const b = geoLayout(geoPoints, 480, 240);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("koordinat negatif |value| tetap terukur (abs)", () => {
    const lay = geoLayout([{ label: "a", lat: 0, lon: 0, value: -50 }, { label: "b", lat: 0, lon: 10, value: 50 }], 480, 240);
    expect(lay.maxAbs).toBe(50);
    expect(lay.markers[0]!.r).toBe(lay.markers[1]!.r);
  });
});

describe("D231 GEO_SILHOUETTE", () => {
  it("setiap ring: >=3 titik, lon/lat dalam range; wrap hanya band bawah Antartika", () => {
    expect(GEO_SILHOUETTE.length).toBeGreaterThanOrEqual(15);
    let wraps = 0;
    for (const ring of GEO_SILHOUETTE) {
      expect(ring.length).toBeGreaterThanOrEqual(3);
      for (const [lon, lat] of ring) {
        expect(Math.abs(lon)).toBeLessThanOrEqual(180);
        expect(Math.abs(lat)).toBeLessThanOrEqual(85);
      }
      // ring kontinu tidak boleh melompat jauh — KECUALI tepi bawah
      // Antartika yang memang membentang selebar peta (jump ±360).
      for (let i = 1; i < ring.length; i++) {
        const d = Math.abs(ring[i]![0] - ring[i - 1]![0]);
        if (d >= 180) wraps++;
        else expect(d).toBeLessThan(180);
      }
    }
    // tepat SATU wrap: pasangan [180,-84] → [-180,-84] di Antartika.
    expect(wraps).toBe(1);
  });
});

// ── layout default + lint ───────────────────────────────────────────────

describe("D231 prepare + lint", () => {
  it("default size geo 480x300 saat w/h absen", () => {
    const doc = parseDiagramDoc(
      JSON.stringify({
        format: "yui-diagram",
        version: 2,
        title: "T",
        size: { w: 600, h: 400 },
        nodes: [{ id: "n1", type: "chart", x: 10, y: 10, chartKind: "geo", geo: { points: geoPoints } }],
        edges: [],
      }),
    );
    expect(doc.ok).toBe(true);
    if (doc.ok) {
      const p = prepareDiagramDoc(doc.doc);
      const n = p.nodes[0] as { w?: number; h?: number };
      expect(n.w).toBe(480);
      expect(n.h).toBe(300);
    }
  });

  it("lint: >24 marker → warn geo-dense", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ label: `p${i}`, lat: 0, lon: 0, value: 1 }));
    const doc = parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: many } })));
    expect(doc.ok).toBe(true);
    if (doc.ok) {
      const issues = diagramLint(prepareDiagramDoc(doc.doc));
      expect(issues.some((i) => i.code === "geo-dense" && i.severity === "warn")).toBe(true);
    }
  });

  it("lint: campur ada/tidak ada value → info geo-mixed-values", () => {
    const mixed = [
      { label: "a", lat: 0, lon: 0, value: 1 },
      { label: "b", lat: 10, lon: 10 },
    ];
    const doc = parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: "geo", geo: { points: mixed } })));
    expect(doc.ok).toBe(true);
    if (doc.ok) {
      const issues = diagramLint(prepareDiagramDoc(doc.doc));
      expect(issues.some((i) => i.code === "geo-mixed-values" && i.severity === "info")).toBe(true);
    }
  });
});
