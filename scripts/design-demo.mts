// Demo D133-D136: lint desain + slop copy + design_lint + design_analyze +
// eval harness. Menjalankan TOOL NYATA lewat registry (persis jalur persona),
// di workspace sementara (dihapus di akhir). Jalankan: npm run design:demo
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registry, resetRegistryForTests } from "../packages/core/src/registry.js";
import { registerDesignTools } from "../packages/core/src/tools/design-tools.js";
import { runDesignLintEval } from "../packages/core/src/design/eval.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-design-demo-"));
resetRegistryForTests();
registerDesignTools(dir);
const ctx = {
  sessionId: "demo",
  turnId: "demo",
  workspacePath: dir,
  emit: () => {},
  requestApproval: async () => true,
};

const line = (t: string) => console.log(`\n===== ${t} =====`);
const j = (v: unknown) => JSON.stringify(v, null, 2);
const findings = (r: Record<string, unknown>) => {
  const l = r.lint as string[] | undefined;
  if (!l) {
    console.log("  lint: (bersih - tidak ada temuan)");
    return;
  }
  for (const f of l) console.log(`  lint: ${f}`);
};

async function call(step: string, name: string, args: unknown): Promise<Record<string, unknown>> {
  line(step);
  const res = await registry.dispatch(name, args, ctx);
  const r = res.result as Record<string, unknown>;
  if (res.isError) {
    console.log(`  ERROR: ${String(r.error)}`);
    return r;
  }
  return r;
}

// 1. Buat file
const created = await call("1. design_create_file", "design_create_file", { name: "Lumina demo" });
const fileId = (created as { fileId: string }).fileId;
const pageId = (created as { page: { id: string } }).page.id;
console.log(`  fileId=${fileId} pageId=${pageId}`);

// 2. Frame bersih (respons tanpa field lint)
const screen = await call("2. design_add_shape - frame bersih (tanpa temuan)", "design_add_shape", {
  fileId,
  pageId,
  shape: { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" },
});
console.log(`  id=${(screen as { id: string }).id}`);
findings(screen);

// 3. Teks bermasalah (font < 12 + kontras lemah) - field lint muncul otomatis
const tagline = await call("3. design_add_shape - teks bermasalah (fs 11, kontras 3.8)", "design_add_shape", {
  fileId,
  pageId,
  parentId: (screen as { id: string }).id,
  shape: { type: "text", name: "Tagline", x: 16, y: 16, width: 340, height: 20, text: "Prototype in minutes, ship in hours", fontSize: 11, color: "#777777" },
});
const taglineId = (tagline as { id: string }).id;
findings(tagline);

// 4. Slop copy (D134)
const hero = await call("4. design_add_shape - slop copy (frasa terlarang)", "design_add_shape", {
  fileId,
  pageId,
  parentId: (screen as { id: string }).id,
  shape: { type: "text", name: "Hero", x: 16, y: 48, width: 340, height: 32, text: "Unlock your team's potential", fontSize: 24, color: "#ffffff" },
});
const heroId = (hero as { id: string }).id;
findings(hero);

// 5. Overlap
const primary = await call("5a. design_add_shape - tombol primer", "design_add_shape", {
  fileId,
  pageId,
  parentId: (screen as { id: string }).id,
  shape: { type: "rect", name: "Primary", x: 40, y: 100, width: 294, height: 48, fill: "#2dd4bf" },
});
const ghost = await call("5b. design_add_shape - rect menumpuk tombol (overlap)", "design_add_shape", {
  fileId,
  pageId,
  parentId: (screen as { id: string }).id,
  shape: { type: "rect", name: "Ghost", x: 60, y: 110, width: 294, height: 48, fill: "#2c2c34" },
});
const ghostId = (ghost as { id: string }).id;
console.log(`  id=${(primary as { id: string }).id}`);
findings(ghost);

// 6. design_lint - seluruh halaman
const lint1 = await call("6. design_lint - seluruh halaman", "design_lint", { fileId });
console.log(`  counts: ${j((lint1 as { counts: unknown }).counts)}`);
for (const f of (lint1 as { findings: Array<{ level: string; rule: string; message: string }> }).findings) {
  console.log(`  [${f.level}] ${f.rule}: ${f.message}`);
}

// 7. Perbaikan satu pass (persis alur design-review skill)
line("7. design_update_shape - perbaiki semuanya (satu pass)");
const fix1 = await registry.dispatch(
  "design_update_shape",
  { fileId, pageId, id: taglineId, patch: { fontSize: 16, color: "#ffffff" } },
  ctx,
);
findings(fix1.result as Record<string, unknown>);
const fix2 = await registry.dispatch(
  "design_update_shape",
  { fileId, pageId, id: heroId, patch: { text: "Renders 12k rows fast" } },
  ctx,
);
findings(fix2.result as Record<string, unknown>);
const fix3 = await registry.dispatch(
  "design_update_shape",
  { fileId, pageId, id: ghostId, patch: { x: 40, y: 180 } },
  ctx,
);
findings(fix3.result as Record<string, unknown>);

const lint2 = await call("8. design_lint - setelah perbaikan", "design_lint", { fileId });
console.log(`  counts: ${j((lint2 as { counts: unknown }).counts)}`);

// 9. Tambah 3 kartu identik (untuk klaster komponen di analyze)
line("9. design_add_shape - 3 kartu identik (kandidat komponen)");
const cardIds: string[] = [];
for (let i = 1; i <= 3; i++) {
  const c = await registry.dispatch(
    "design_add_shape",
    {
      fileId,
      pageId,
      parentId: (screen as { id: string }).id,
      shape: { type: "frame", name: `Card ${i}`, x: 16, y: 240 + (i - 1) * 104, width: 358, height: 96, fill: "#2c2c34", radius: 8 },
    },
    ctx,
  );
  cardIds.push((c.result as { id: string }).id);
  await registry.dispatch(
    "design_add_shape",
    {
      fileId,
      pageId,
      parentId: cardIds[i - 1]!,
      shape: { type: "text", name: `CardTitle`, x: 12, y: 12, width: 200, height: 20, text: `Card ${i}`, fontSize: 14, color: "#ffffff" },
    },
    ctx,
  );
}
console.log(`  3 kartu + judul ditambahkan (semua respons tanpa temuan)`);

// 10. design_analyze
const an = await call("10. design_analyze - ringkasan file", "design_analyze", { fileId });
const a = an as {
  summary: Record<string, unknown>;
  colors: Array<{ value: string; count: number; uses: Array<{ prop: string; shapeName: string }> }>;
  typography: Array<{ family: string; size: number; weight: number; count: number }>;
  clusters: Array<{ count: number; example: { name: string } }>;
  pages: Array<{ name: string; screens: Array<{ name: string; width: number; height: number }> }>;
};
console.log(`  summary : ${j(a.summary)}`);
console.log(`  screens : ${a.pages[0]!.screens.map((s) => `${s.name} ${s.width}x${s.height}`).join(", ")}`);
for (const c of a.colors) console.log(`  color   : ${c.value} x${c.count} (${c.uses.map((u) => `${u.prop}/${u.shapeName}`).slice(0, 3).join(", ")})`);
for (const t of a.typography) console.log(`  type    : ${t.family} ${t.size}/${t.weight} x${t.count}`);
for (const c of a.clusters) console.log(`  cluster : komponen berulang x${c.count} (contoh: ${c.example.name})`);

// 11. Eval harness (P5)
line("11. eval harness - golden task lint (D136)");
const report = runDesignLintEval(fs.mkdtempSync(path.join(os.tmpdir(), "yui-eval-")));
for (const t of report.tasks) {
  console.log(`  ${t.pass ? "PASS" : "FAIL"}  ${t.id.padEnd(10)} ${t.description}  (${t.found}/${t.expected} expected)`);
}
console.log(`  score: ${report.score}%  (${report.passed}/${report.total} task)`);

fs.rmSync(dir, { recursive: true, force: true });
console.log("\nDemo selesai (workspace sementara dihapus).");
