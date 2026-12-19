// @yuika/core, D172: model data diagram visual (.diagram.json).
// Persona menulis dokumen deklaratif via tool diagram_write; user melihat
// preview read-only di tab Diagram (canvas renderer + export PNG).
// Berbeda dari skill diagram-design (HTML/SVG mandiri), format ini
// NATIVE Yuika: tervalidasi zod, node kaya (tabel/chart/metric/image/
// shape/code) untuk laporan riset visual ala pitching deck.
// Referensi konsep: draw.io (node-edge), Mermaid (deklaratif) — dilebur
// jadi JSON milik sendiri karena kebutuhan melampaui flowchart.
import { z } from "zod";

/** Batas ukuran supaya canvas tetap sehat (read-only, tanpa editor). */
export const DIAGRAM_MAX_NODES = 80;
export const DIAGRAM_MAX_EDGES = 120;

const idField = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9._-]*$/i, "id: huruf/angka (mulai alfanumerik), titik, garis, underscore");

const titleField = z.string().min(1).max(300);

/** Filosofi panjang teks (fix user 2026-12): renderer me-WRAP semua label
 *  di dalam kotak node, jadi cap keras hanya menjaga payload absurd — bukan
 *  gaya. Kegagalan nyata "nodes.8.label: Too big <=120" saat persona menulis
 *  label deskriptif panjang → limit dinaikkan toleran; panduan "label pendek"
 *  tetap tanggung jawab skill diagram-maker, bukan validator. */
const LABEL_MAX = 400;
const TEXT_MAX = 4000;

/** Common fields semua node: posisi dunia + ukuran + gaya kartu. */
const nodeCommon = {
  id: idField,
  x: z.number().min(-2000).max(20000),
  y: z.number().min(-2000).max(20000),
  w: z.number().min(24).max(4000),
  h: z.number().min(24).max(4000),
  /** card = panel fill + stroke (default); plain = tanpa latar. */
  style: z.enum(["card", "plain"]).optional(),
  title: z.string().max(300).optional(),
};

const textNode = z.object({ ...nodeCommon, type: z.literal("text"), text: z.string().max(TEXT_MAX) });

const shapeNode = z.object({
  ...nodeCommon,
  type: z.literal("shape"),
  shapeKind: z.enum(["rect", "circle", "diamond"]),
  label: z.string().max(LABEL_MAX).optional(),
});

const tableNode = z
  .object({
    ...nodeCommon,
    type: z.literal("table"),
    columns: z.array(z.string().max(200)).min(1).max(8),
    rows: z.array(z.array(z.string().max(LABEL_MAX)).min(1).max(8)).max(20),
  })
  .refine((t) => t.rows.every((r) => r.length === t.columns.length), {
    message: "tiap baris harus punya jumlah sel = jumlah kolom",
  });

const chartNode = z.object({
  ...nodeCommon,
  type: z.literal("chart"),
  chartKind: z.enum(["bar", "line", "pie"]),
  categories: z.array(z.string().max(200)).max(24).optional(),
  series: z
    .array(
      z.object({
        name: z.string().max(200).optional(),
        values: z.array(z.number()).min(1).max(24),
      }),
    )
    .min(1)
    .max(3),
});

const imageNode = z.object({
  ...nodeCommon,
  type: z.literal("image"),
  /** path relatif workspace project atau URL http(s). */
  src: z.string().min(1).max(500),
});

const metricNode = z.object({
  ...nodeCommon,
  type: z.literal("metric"),
  value: z.string().min(1).max(32),
  label: z.string().max(300).optional(),
  delta: z.string().max(64).optional(),
});

const codeNode = z.object({
  ...nodeCommon,
  type: z.literal("code"),
  code: z.string().max(2000),
});

export const DiagramNode = z.discriminatedUnion("type", [
  textNode,
  shapeNode,
  tableNode,
  chartNode,
  imageNode,
  metricNode,
  codeNode,
]);

export const DiagramEdge = z.object({
  from: idField,
  to: idField,
  label: z.string().max(200).optional(),
  kind: z.enum(["arrow", "line", "dashed"]).optional(),
});

export const DiagramDoc = z
  .object({
    format: z.literal("yui-diagram"),
    version: z.literal(1),
    title: titleField,
    size: z.object({ w: z.number().min(200).max(12000), h: z.number().min(200).max(12000) }),
    nodes: z.array(DiagramNode).min(1).max(DIAGRAM_MAX_NODES),
    edges: z.array(DiagramEdge).max(DIAGRAM_MAX_EDGES).default([]),
  })
  .superRefine((doc, add) => {
    const ids = new Set<string>();
    for (const n of doc.nodes) {
      if (ids.has(n.id)) add.addIssue({ code: "custom", path: ["nodes"], message: `id duplikat: ${n.id}` });
      ids.add(n.id);
    }
    for (const e of doc.edges) {
      if (!ids.has(e.from)) add.addIssue({ code: "custom", path: ["edges"], message: `edge.from tidak ada di nodes: ${e.from}` });
      if (!ids.has(e.to)) add.addIssue({ code: "custom", path: ["edges"], message: `edge.to tidak ada di nodes: ${e.to}` });
    }
  });

export type DiagramNode = z.infer<typeof DiagramNode>;
export type DiagramEdge = z.infer<typeof DiagramEdge>;
export type DiagramDoc = z.infer<typeof DiagramDoc>;

/** Parse + validasi JSON mentah jadi DiagramDoc; kembalikan error ramah. */
export function parseDiagramDoc(raw: string): { ok: true; doc: DiagramDoc } | { ok: false; errors: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    return { ok: false, errors: [`JSON tidak valid: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const parsed = DiagramDoc.safeParse(json);
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    return { ok: false, errors };
  }
  return { ok: true, doc: parsed.data };
}

/** Bounding box node (world); dipakai auto-fit + cek node di luar kanvas. */
export function diagramBounds(doc: DiagramDoc): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of doc.nodes) {
    x0 = Math.min(x0, n.x);
    y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + n.w);
    y1 = Math.max(y1, n.y + n.h);
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: doc.size.w, h: doc.size.h };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
