// P5 (D136): eval harness lint desain — subset bench Lakar yang
// deterministik (task golden + skor). Sisi LLM-judge / runner Claude
// Lakar TIDAK diadopsi (butuh infra eksternal); engine lint Yuika
// deterministik, jadi "juri" = temuan engine vs ekspektasi golden task.
// Setiap task = daftar shape + temuan yang HARUS terpicu (recall) dan
// yang TIDAK BOLEH terpicu (precision). Dipakai test design-eval.test.ts
// (regresi rule) + script demo (npm run design:demo).
import { createDesignFile, addDesignShape, getDesignFile } from "./store.js";
import { lintPage, type LintFinding } from "./lint.js";
import type { DesignShape } from "./model.js";

export interface EvalShapeSpec {
  name: string;
  parent?: string;
  [k: string]: unknown;
}

export interface EvalExpect {
  rule: string;
  /** Nama layer yang harus tercantum di temuan. */
  shape: string;
}

export interface EvalReject {
  rule: string;
  shape?: string;
}

export interface EvalTask {
  id: string;
  description: string;
  shapes: EvalShapeSpec[];
  expect: EvalExpect[];
  reject?: EvalReject[];
}

export interface EvalTaskResult {
  id: string;
  description: string;
  pass: boolean;
  found: number;
  expected: number;
  misses: EvalExpect[];
  falsePositives: LintFinding[];
}

export interface EvalReport {
  tasks: EvalTaskResult[];
  passed: number;
  total: number;
  score: number; // 0..100
}

/** Golden task set — jangan ubah ekspektasi tanpa menaikkan kesadaran rule. */
export const DESIGN_LINT_TASKS: EvalTask[] = [
  {
    id: "contrast",
    description: "Kontras WCAG: abu mid di latar gelap terdeteksi; putih dan teks besar lolos",
    shapes: [
      { name: "Screen", type: "frame", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" },
      { name: "Muted", type: "text", parent: "Screen", x: 16, y: 16, width: 200, height: 20, text: "Muted label", fontSize: 16, color: "#777777" },
      { name: "White", type: "text", parent: "Screen", x: 16, y: 48, width: 200, height: 20, text: "White label", fontSize: 16, color: "#ffffff" },
      { name: "Large", type: "text", parent: "Screen", x: 16, y: 80, width: 200, height: 32, text: "Large label", fontSize: 24, color: "#777777" },
    ],
    expect: [{ rule: "contrast", shape: "Muted" }],
    reject: [
      { rule: "contrast", shape: "White" },
      { rule: "contrast", shape: "Large" },
    ],
  },
  {
    id: "typography",
    description: "fontSize < 12 error; 17 off type scale (nearest 16); 16 bersih",
    shapes: [
      { name: "Screen", type: "frame", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" },
      { name: "Tiny", type: "text", parent: "Screen", x: 16, y: 16, width: 200, height: 16, text: "tiny", fontSize: 11, color: "#ffffff" },
      { name: "Odd", type: "text", parent: "Screen", x: 16, y: 48, width: 200, height: 20, text: "odd", fontSize: 17, color: "#ffffff" },
      { name: "Body", type: "text", parent: "Screen", x: 16, y: 80, width: 200, height: 24, text: "body", fontSize: 16, color: "#ffffff" },
    ],
    expect: [
      { rule: "font-min", shape: "Tiny" },
      { rule: "type-scale", shape: "Odd" },
    ],
    reject: [
      { rule: "font-min", shape: "Body" },
      { rule: "type-scale", shape: "Body" },
    ],
  },
  {
    id: "slop",
    description: "Frasa terlarang en + id terdeteksi; copy konkret dan layer Input lolos",
    shapes: [
      { name: "Screen", type: "frame", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" },
      { name: "Hero", type: "text", parent: "Screen", x: 16, y: 16, width: 340, height: 32, text: "Unlock your potential today", fontSize: 24, color: "#ffffff" },
      { name: "CTA", type: "text", parent: "Screen", x: 16, y: 64, width: 340, height: 20, text: "Klik di sini", fontSize: 16, color: "#ffffff" },
      { name: "Plain", type: "text", parent: "Screen", x: 16, y: 96, width: 200, height: 24, text: "Start free trial", fontSize: 16, color: "#ffffff" },
      { name: "Input", type: "text", parent: "Screen", x: 16, y: 128, width: 200, height: 20, text: "Learn more", fontSize: 16, color: "#ffffff" },
    ],
    expect: [
      { rule: "slop", shape: "Hero" },
      { rule: "slop", shape: "CTA" },
    ],
    reject: [
      { rule: "slop", shape: "Plain" },
      { rule: "slop", shape: "Input" },
    ],
  },
  {
    id: "overlap",
    description: "Rect solid bertumpuk > 25% terdeteksi; rect terpisah bersih",
    shapes: [
      { name: "Screen", type: "frame", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" },
      { name: "Card A", type: "rect", parent: "Screen", x: 0, y: 0, width: 200, height: 100, fill: "#2c2c34" },
      { name: "Card B", type: "rect", parent: "Screen", x: 100, y: 0, width: 200, height: 100, fill: "#2c2c34" },
      { name: "Card C", type: "rect", parent: "Screen", x: 0, y: 200, width: 200, height: 100, fill: "#2c2c34" },
    ],
    expect: [{ rule: "overlap", shape: "Card B" }],
    reject: [{ rule: "overlap", shape: "Card C" }],
  },
  {
    id: "hygiene",
    description: "Whitespace, emoji, nama default, overflow estimasi",
    shapes: [
      { name: "Screen", type: "frame", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" },
      { name: "Spaced", type: "text", parent: "Screen", x: 16, y: 16, width: 300, height: 20, text: "  double  space ", fontSize: 16, color: "#ffffff" },
      { name: "Wave", type: "text", parent: "Screen", x: 16, y: 48, width: 300, height: 20, text: "Hi \u{1F44B}", fontSize: 16, color: "#ffffff" },
      { name: "Text 1", type: "frame", parent: "Screen", x: 16, y: 80, width: 358, height: 96, fill: "#2c2c34" },
      { name: "Long", type: "text", parent: "Text 1", x: 12, y: 12, width: 60, height: 20, text: "Continuewithyouremailplease", fontSize: 16, color: "#ffffff" },
    ],
    expect: [
      { rule: "whitespace", shape: "Spaced" },
      { rule: "emoji", shape: "Wave" },
      { rule: "default-name", shape: "Text 1" },
      { rule: "text-overflow", shape: "Long" },
    ],
  },
  {
    id: "clean",
    description: "Layar bersih: TIDAK ADA temuan (regresi false-positive)",
    shapes: [
      { name: "Screen", type: "frame", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" },
      { name: "Header", type: "frame", parent: "Screen", x: 0, y: 0, width: 390, height: 64, fill: "#16161c" },
      { name: "Title", type: "text", parent: "Header", x: 16, y: 20, width: 340, height: 32, text: "Boards", fontSize: 24, color: "#ffffff" },
      { name: "Body", type: "text", parent: "Screen", x: 16, y: 96, width: 340, height: 24, text: "Start free trial", fontSize: 16, color: "#ffffff" },
      { name: "Card", type: "rect", parent: "Screen", x: 16, y: 144, width: 358, height: 96, fill: "#2c2c34" },
    ],
    expect: [],
    reject: [
      { rule: "contrast" },
      { rule: "font-min" },
      { rule: "type-scale" },
      { rule: "slop" },
      { rule: "overlap" },
      { rule: "default-name" },
      { rule: "whitespace" },
      { rule: "emoji" },
      { rule: "text-overflow" },
      { rule: "grid" },
    ],
  },
];

/** Jalankan seluruh golden task di workspace dir (file per task). */
export function runDesignLintEval(workspacePath: string): EvalReport {
  const tasks: EvalTaskResult[] = [];
  for (const task of DESIGN_LINT_TASKS) {
    const file = createDesignFile(workspacePath, `eval-${task.id}`);
    const page = file.pages[0]!;
    const ids = new Map<string, string>();
    const shapes: DesignShape[] = [];
    for (const spec of task.shapes) {
      const { name, parent, ...rest } = spec;
      const parentId = parent ? (ids.get(parent) ?? null) : null;
      const s = addDesignShape(workspacePath, file.id, page.id, { ...rest, name } as never, parentId);
      ids.set(name, s.id);
      shapes.push(s);
    }
    const fresh = getDesignFile(workspacePath, file.id)!;
    const findings = lintPage(fresh.pages[0]!);
    const idOf = (shape: string): string | undefined => ids.get(shape);
    const matches = (f: LintFinding, rule: string, shape?: string): boolean => {
      if (f.rule !== rule) return false;
      if (!shape) return true;
      return f.shapeName === shape || (f.shapeIds?.includes(idOf(shape)!) ?? false);
    };
    const found = task.expect.filter((e) => findings.some((f) => matches(f, e.rule, e.shape))).length;
    const misses = task.expect.filter((e) => !findings.some((f) => matches(f, e.rule, e.shape)));
    const falsePositives = findings.filter((f) => (task.reject ?? []).some((r) => matches(f, r.rule, r.shape)));
    tasks.push({
      id: task.id,
      description: task.description,
      pass: misses.length === 0 && falsePositives.length === 0,
      found,
      expected: task.expect.length,
      misses,
      falsePositives,
    });
  }
  const passed = tasks.filter((t) => t.pass).length;
  return { tasks, passed, total: tasks.length, score: Math.round((passed / tasks.length) * 100) };
}
