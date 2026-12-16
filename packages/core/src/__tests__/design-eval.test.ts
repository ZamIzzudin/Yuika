// P5 (D136): golden task lint desain lulus penuh — regresi rule apapun
// (recall miss / false positive) memutus test ini.
import { it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runDesignLintEval, DESIGN_LINT_TASKS } from "../design/eval.js";

let dir: string = "";
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-eval-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

it("eval harness: seluruh golden task pass (score 100)", () => {
  const report = runDesignLintEval(dir);
  expect(report.total).toBeGreaterThanOrEqual(6);
  expect(report.score).toBe(100);
  expect(report.passed).toBe(report.total);
  for (const t of report.tasks) {
    // detail kegagalan agar mudah dibaca kalau merah
    expect({ id: t.id, misses: t.misses, falsePositives: t.falsePositives.map((f) => `${f.rule}: ${f.message}`) }).toEqual({
      id: t.id,
      misses: [],
      falsePositives: [],
    });
  }
});

it("eval harness: task clean benar-benar nol temuan", () => {
  const report = runDesignLintEval(dir);
  const clean = report.tasks.find((t) => t.id === "clean")!;
  // expect kosong + reject semua rule → pass = nol temuan sama sekali
  const task = DESIGN_LINT_TASKS.find((t) => t.id === "clean")!;
  expect(task.reject!.length).toBeGreaterThanOrEqual(10);
  expect(clean.pass).toBe(true);
});

it("eval harness: file eval tidak mengotori antar-task (nama file unik)", () => {
  const report = runDesignLintEval(dir);
  const names = report.tasks.map((t) => `eval-${t.id}`);
  expect(new Set(names).size).toBe(names.length);
});
