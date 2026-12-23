// @yuika/core, D173: tools Sculpt Studio — persona menulis source DSL
// `.sculpt` ke workspace project; kernel in-process @yuika/sculpt (manifold-
// 3d, Apache-2.0) mengevaluasi → `.glb` + `.png` + facts deterministik.
// TANPA proses eksternal (bukan npx, bukan spawn — pengalaman redroid):
// eval ~ratusan ms in-process, jalan di sandbox/CI tanpa network.
// User melihat .png di tab Files (kartu artefak via attach_artifact);
// viewer 3D interaktif = D174; persona Angelo = D175.
import { z } from "zod";
import { registry } from "../registry.js";
import {
  buildSculpt,
  parseSculpt,
  evalSculpt,
  qualityReport,
  renderScene,
  bakeScene,
  writeBakedGlb,
  planCameraProfile,
  type RenderProfile,
  type RenderOpts,
  type RenderResult,
  type SculptDoc,
} from "@yuika/sculpt";
import { safeProjectPath } from "../project/files.js";
import { moduleLogger } from "../logger.js";
import * as fs from "node:fs";
import * as path from "node:path";

const log = moduleLogger("sculpt");

const ALLOWED_PREFIXES = ["assets/", "code/", "docs/", "reports/"];

const evalSchema = z.object({
  path: z
    .string()
    .min(1)
    .optional()
    .describe("path relatif workspace, harus berakhir .sculpt (mis. assets/robot.sculpt); wajib kecuali probe=true"),
  source: z.string().min(1).describe("isi file .sculpt (DSL yui-sculpt v1)"),
  /** D198: probe = iterasi tanpa menulis file (workspace bersih). */
  probe: z
    .boolean()
    .optional()
    .describe("true = validasi+eval TANPA menulis file (iterasi cepat, workspace tetap bersih); path diabaikan"),
}).refine((a) => a.probe === true || (a.path !== undefined && a.path.length > 0), {
  message: "path is required in save mode (or set probe=true to iterate without writing files)",
});

const readSchema = z.object({
  path: z.string().min(1).describe("path relatif workspace file .sculpt yang sudah ada"),
});

function sculptPrefix(rel: string): string | null {
  const ok = ALLOWED_PREFIXES.some((p) => rel.startsWith(p));
  return ok ? null : `Menulis file 3D di luar assets|code|docs|reports (${rel.split("/")[0] ?? "root"})`;
}

function stemOf(rel: string): { sculpt: string; glb: string; png: string } {
  const noExt = rel.slice(0, -".sculpt".length);
  return { sculpt: rel, glb: `${noExt}.glb`, png: `${noExt}.png` };
}

const PROBES_DIR = "_probes";
const VIEW_NAMES = ["front", "back", "left", "right", "top", "iso"];

/** D209: probe render tulis ke _probes/ — disembunyikan dari tree Files
 *  dan zip project. Keep-last: probe render baru membersihkan isi lama
 *  (deterministik di mesin, tidak bergantung perilaku model). */
async function purgeProbes(workspacePath: string): Promise<void> {
  try {
    await fs.promises.rm(safeProjectPath(workspacePath, PROBES_DIR), { recursive: true, force: true });
  } catch {
    /* best-effort: tree tetap menyembunyikan sisanya */
  }
}

/** D209: <stem>-<view>.png = render sudut dari geometri LAMA; source
 *  disimpan ulang → render itu basi → dihapus supaya workspace bersih. */
async function removeStaleViewPngs(workspacePath: string, png: string): Promise<void> {
  for (const v of VIEW_NAMES) {
    try {
      await fs.promises.rm(safeProjectPath(workspacePath, png.replace(/\.png$/, `-${v}.png`)), { force: true });
    } catch {
      /* best-effort */
    }
  }
}

export function registerSculptTools(): void {
  /** D201: format durasi ms jujur (ms di bawah 1s; s satu desimal). */
function fmtDur(ms: number): string {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}
registry.register({
    name: "asset3d_eval",
    description:
      "Bangun aset 3D dari source DSL yui-sculpt v1 (clean-room Yuika, in-process). Menulis 3 file di workspace: source .sculpt (teks, bisa di-edit ulang), .glb (glTF 2.0 Y-up, PBR factors — siap dipakai kode three.js/game/web), .png (render studio deterministik, zero-GPU — thumbnail/kartu artefak). probe=true (D198): validasi+eval TANPA menulis file — iterasi cepat, workspace tetap bersih; kerja BERTAHAP: simpan aset di SATU path stabil sejak blockout lalu tulis ulang path sama di tiap tahap (tab Sculpt me-render ulang otomatis, user memantau progresnya; menyimpan otomatis membersihkan _probes/ dan PNG sudut basi, D209). Grammar: part NAME = prim(...) + prim(...) - prim(...) dengan postfix .move(x,y,z) .rot(deg) .scale(s) .mirror(x=1) .on(part, face, gap=) .repeat(n, r=) ; primitif: box(w,h,d) cyl(r,h,r2,seg) sphere(r,seg) torus(R,r,seg) revolve(pts,deg,seg) extrude(pts,h) ; atribut part: mat color=#rrggbb metal=0..1 rough=0..1 emissive= alpha= name=, pivot x y z, parent otherPart. Konvensi: Y-up, satuan METER, primitif bottom-anchored (berdiri di lantai). Response menyertakan facts (volume, bbox, tris) + warning — perbaiki lalu tulis ulang bila ada warning. Satuan meter: objek stylized biasanya 0.2-3 m.",
    parameters: evalSchema,
    approvalPolicy: (args: z.infer<typeof evalSchema>) =>
      // D198: probe tak menulis apa pun — bebas-approval; path kosong
      // di-fail di handler (bukan di sini) agar pesannya jelas.
      args.probe === true || !args.path
        ? null
        : sculptPrefix(args.path.replace(/\\/g, "/")),
    handler: async (args: z.infer<typeof evalSchema>, ctx) => {
      const probe = args.probe === true;
      const rel = (args.path ?? "").replace(/\\/g, "/");
      if (!probe && !rel?.toLowerCase().endsWith(".sculpt")) {
        return { result: { error: "path is required and must end with .sculpt (or set probe=true to iterate without writing files)" }, isError: true };
      }
      const res = await buildSculpt(args.source);
      if (!res.ok) {
        const issues = res.issues
          .slice(0, 12)
          .map((i) => (i.line > 0 ? `line ${i.line}: ${i.message}` : i.message));
        return { result: { error: `sculpt invalid: ${issues.join("; ")}` }, isError: true };
      }
      const { glb, png } = stemOf(rel);
      if (!probe) {
        const abs = safeProjectPath(ctx.workspacePath, rel);
        await fs.promises.mkdir(path.dirname(abs), { recursive: true });
        await fs.promises.writeFile(abs, args.source, "utf-8");
        await fs.promises.writeFile(safeProjectPath(ctx.workspacePath, glb), res.glb);
        await fs.promises.writeFile(safeProjectPath(ctx.workspacePath, png), res.png);
        // D209: aset final tersimpan → probe render & PNG sudut dari
        // geometri lama tidak dipakai lagi → dibersihkan otomatis.
        await purgeProbes(ctx.workspacePath);
        await removeStaleViewPngs(ctx.workspacePath, png);
      }
      log.info({ path: rel, probe, parts: res.facts.parts.length, tris: res.facts.totalTris }, "sculpt built");
      // D190 (Batch 4): quality gate kernel - severity jujur (critical blokir PASS).
      const q = qualityReport(res.eval);
      const critical = q.issues.filter((i) => i.severity === "critical");
      return {
        result: {
          ...(probe ? { probed: true } : { path: rel, glb, png }),
          parts: res.facts.parts.length,
          totalTris: res.facts.totalTris,
          // D201: durasi per section (wall-clock) — user melihat
          // berapa lama iterasi berjalan.
          sections: `parse ${fmtDur(res.timings.parseMs)}, eval ${fmtDur(res.timings.evalMs)}, glb ${fmtDur(res.timings.glbMs)}, png ${fmtDur(res.timings.pngMs)}, total ${fmtDur(res.timings.totalMs)}`,
          quality: q.gate,
          bounds: res.facts.boundsMin && res.facts.boundsMax ? [res.facts.boundsMin, res.facts.boundsMax] : null,
          heightM: res.facts.heightM,
          footprintM: res.facts.footprintM,
          partFacts: res.facts.parts.map((p) => ({
            name: p.name,
            tris: p.tris,
            volumeM3: p.volumeM3,
            bbox: [p.bboxMin, p.bboxMax],
          })),
          warnings: res.eval.warnings.length ? res.eval.warnings : undefined,
          criticalIssues: critical.length ? critical.map((i) => `${i.part}: ${i.message}`) : undefined,
          junctions: q.junctions.length
            ? q.junctions.slice(0, 8).map((j) =>
                j.bboxOverlap ? `${j.parts[0]} + ${j.parts[1]}: bboxes overlap` : `${j.parts[0]} + ${j.parts[1]}: gap ${j.gapM} m`,
              )
            : undefined,
          note: probe
            ? "probe: tidak ada file yang ditulis — panggil tanpa probe (path tetap) untuk menyimpan; simpan di tiap tahap (bukan hanya final) agar user melihat progres di tab Sculpt"
            : q.gate === "fail"
              ? `aset tersimpan (tab Files: .glb/.png/.sculpt) TAPI quality gate FAIL (${q.critical} critical): perbaiki dulu sebelum dipakai`
              : res.eval.warnings.length
                ? "aset 3D tersimpan (tab Files: .glb/.png/.sculpt), TAPI ada warning di atas - perbaiki lalu eval ulang"
                : "aset 3D siap: .glb untuk kode, .png preview render, .sculpt source; attach_artifact bila ingin kartu di chat",
        },
      };
    },
  });

  registry.register({
    name: "asset3d_inspect",
    description:
      "Baca file .sculpt yang ada di workspace (tulisan kamu atau persona lain) dan kembalikan facts geometri deterministic: volume, luas permukaan, bbox, tris, status watertight per part + total. Tanpa menulis ulang output. Pakai untuk verifikasi ukuran/proporsi sebelum render, atau cek kerja persona lain.",
    parameters: readSchema,
    approvalPolicy: () => null,
    handler: async (args: z.infer<typeof readSchema>, ctx) => {
      const rel = args.path.replace(/\\/g, "/");
      if (!rel.toLowerCase().endsWith(".sculpt")) {
        return { result: { error: "path harus berakhiran .sculpt" }, isError: true };
      }
      const abs = safeProjectPath(ctx.workspacePath, rel);
      let source: string;
      try {
        source = await fs.promises.readFile(abs, "utf-8");
      } catch {
        return { result: { error: `file tidak ditemukan: ${rel}` }, isError: true };
      }
      const parsed = parseSculpt(source);
      if (!parsed.doc) {
        const issues = parsed.issues.slice(0, 12).map((i) => `line ${i.line}: ${i.message}`);
        return { result: { error: `sculpt invalid: ${issues.join("; ")}` }, isError: true };
      }
      try {
        const ev = await evalSculpt(parsed.doc as SculptDoc);
        const parts = ev.parts.map((p) => ({
          name: p.name,
          parent: p.parent,
          tris: p.tris,
          verts: p.verts,
          volumeM3: Math.round(p.volume * 1e6) / 1e6,
          areaM2: Math.round(p.area * 1e4) / 1e4,
          bbox: [p.bboxMin, p.bboxMax],
          status: p.status,
        }));
        return {
          result: {
            path: rel,
            title: ev.title,
            parts,
            warnings: ev.warnings.length ? ev.warnings : undefined,
          },
        };
      } catch (err) {
        return { result: { error: err instanceof Error ? err.message : String(err) }, isError: true };
      }
    },
  });

  registry.register({
    name: "asset3d_render",
    description:
      "Render ulang PNG studio dari file .sculpt yang ada (ubah kamera/format tanpa mengubah geometri): az (azimuth derajat), el (elevasi derajat), w/h (64..4096), bg (#rrggbb), clay (true = netral abu tanpa warna, untuk menilai bentuk), views (daftar sudut dipisah koma: front/back/left/right/top/iso — menulis satu PNG per sudut, D206 multi-angle satu perintah). debug (normal/depth/shadow/ao/albedo/direct/ambient/wireframe — visualisasi satu subsystem untuk diagnosis artefak, D210), shading (blinn-phong default | ggx microfacet, D210), shadowRes (512 default D212 | 256 opt-in utk render cepat), aoSamples (8 default | 12 | 16), profile (auto/iso/closeup/interior — strategi kamera dari fakta adegan, D210; az/el eksplisit tetap menang). Menulis ulang .png (dan .glb — deterministik, byte identik bila source tak berubah). probe=true (D209): PNG ke _probes/ sementara (tersembunyi + auto-bersih) untuk iterasi review. Pakai untuk iterasi angle/thumbnail/review multi-sudut.",
    parameters: z.object({
      path: z.string().min(1).describe("path relatif workspace file .sculpt"),
      az: z.number().min(-360).max(360).optional().describe("azimuth kamera (derajat)"),
      el: z.number().min(-90).max(90).optional().describe("elevasi kamera (derajat)"),
      w: z.number().int().min(64).max(4096).optional(),
      h: z.number().int().min(64).max(4096).optional(),
      bg: z.string().regex(/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/).optional().describe("warna latar #rrggbb"),
      clay: z.boolean().optional().describe("mode clay: semua part abu netral (menilai bentuk tanpa warna)"),
      views: z.string().regex(/^[a-z,]+$/).optional().describe("sudut multi-render dipisah koma (front/back/left/right/top/iso)"),
      profile: z.enum(["auto", "iso", "closeup", "interior"]).optional().describe("profil kamera strategis: auto (heuristik bentuk), iso (studio standar), closeup (framing ketat part terbesar), interior (eye-level fov lebar)")
        ,
      debug: z.enum(["normal", "depth", "shadow", "ao", "albedo", "direct", "ambient", "wireframe"]).optional().describe("mode diagnostik: visualisasi satu subsystem (normal/depth/shadow/ao/albedo/direct/ambient/wireframe)")
        ,
      shading: z.enum(["blinn-phong", "ggx"]).optional().describe("model shading: blinn-phong (default, look studio) atau ggx (microfacet, roughness-aware)")
        ,
      shadowRes: z.union([z.literal(256), z.literal(512)]).optional().describe("resolusi shadow map: 512 default (PCF 5x5, D212) atau 256 (PCF 3x3, cepat)")
        ,
      aoSamples: z.union([z.literal(8), z.literal(12), z.literal(16)]).optional().describe("jumlah sampel SSAO: 8/12/16 (pola tetap)")
        ,
      probe: z.boolean().optional().describe("D209: render sementara ke _probes/ (tersembunyi dari Files, otomatis dibersihkan saat aset final disimpan) — iterasi review tanpa mengotori workspace"),
    }),
    approvalPolicy: (args: { path: string; probe?: boolean }) =>
      // D209: probe render tak menyentuh file project → bebas-approval.
      args.probe === true ? null : sculptPrefix(args.path.replace(/\\/g, "/")),
    handler: async (
      args: { path: string; az?: number; el?: number; w?: number; h?: number; bg?: string; clay?: boolean; views?: string;
          profile?: "auto" | "iso" | "closeup" | "interior";
          debug?: "normal" | "depth" | "shadow" | "ao" | "albedo" | "direct" | "ambient" | "wireframe";
          shading?: "blinn-phong" | "ggx";
          shadowRes?: 256 | 512;
          aoSamples?: 8 | 12 | 16;
          probe?: boolean },
      ctx,
    ) => {
      const rel = args.path.replace(/\\/g, "/");
      if (!rel.toLowerCase().endsWith(".sculpt")) {
        return { result: { error: "path harus berakhiran .sculpt" }, isError: true };
      }
      const abs = safeProjectPath(ctx.workspacePath, rel);
      let source: string;
      try {
        source = await fs.promises.readFile(abs, "utf-8");
      } catch {
        return { result: { error: `file tidak ditemukan: ${rel}` }, isError: true };
      }
      const parsed = parseSculpt(source);
      if (!parsed.doc) {
        return { result: { error: "sculpt invalid: baca ulang file dan perbaiki dulu" }, isError: true };
      }
      try {
        const ev = await evalSculpt(parsed.doc as SculptDoc);
        // D201: durasi render jujur di result.
        const rt0 = Date.now();
        // D200: pose statis → render memakai renderParts (posed).
        // D206: clay (bentuk tanpa warna) + views multi-sudut satu
        // perintah (panduan agent: render jauh/dekat/minimal dua sudut).
        const VIEWS: Record<string, { az: number; el: number }> = {
          front: { az: 0, el: 10 },
          back: { az: 180, el: 10 },
          left: { az: -90, el: 10 },
          right: { az: 90, el: 10 },
          top: { az: 35, el: 80 },
          iso: { az: 35, el: 18 },
        };
        const base: RenderOpts = {
          w: args.w ?? ev.render.w,
          h: args.h ?? ev.render.h,
          bg: args.bg ?? ev.render.bg,
          lights: ev.lights,
          clay: args.clay === true,
          // D210: opsi kernel render (diagnostik + kualitas) — opsional,
          // default = perilaku lama (blinn-phong, shadow 256, AO 8).
          ...(args.debug ? { debug: args.debug } : {}),
          ...(args.shading ? { shading: args.shading } : {}),
          ...(args.shadowRes ? { shadowRes: args.shadowRes } : {}),
          ...(args.aoSamples ? { ao: { samples: args.aoSamples } } : {}),
        };
        // D210 (spec 11/16.2): strategi kamera dari fakta adegan —
        // hanya saat user TIDAK memberi az/el eksplisit (menang).
        const profile: RenderProfile = args.profile ?? ev.render.profile ?? "auto";
        let camAz = args.az ?? ev.render.az;
        let camEl = args.el ?? ev.render.el;
        let strategyNote: string | undefined;
        if (args.az === undefined && args.el === undefined && profile !== "auto") {
          const plan = planCameraProfile(ev.renderParts, profile);
          camAz = plan.az;
          camEl = plan.el;
          base.gap = plan.gap;
          base.fovYDeg = plan.fovYDeg;
          strategyNote = `camera profile ${profile}: ${plan.reason}`;
        }
        const { glb, png } = stemOf(rel);
        // D209: probe → semua PNG ke _probes/ (keep-last; tersembunyi;
        // dibersihkan otomatis saat aset final disimpan via asset3d_eval).
        const probe = args.probe === true;
        if (probe) {
          await purgeProbes(ctx.workspacePath);
          await fs.promises.mkdir(safeProjectPath(ctx.workspacePath, PROBES_DIR), { recursive: true });
        }
        const basePng = probe ? `${PROBES_DIR}/${png.split("/").pop()}` : png;
        const viewNames = (args.views ?? "")
          .split(",")
          .map((v) => v.trim())
          .filter((v) => v.length > 0);
        for (const v of viewNames) {
          if (!VIEWS[v]) {
            return { result: { error: `unknown view "${v}" (available: ${Object.keys(VIEWS).join(", ")})` }, isError: true };
          }
        }
        if (viewNames.length > 0) {
          // multi-sudut: satu PNG per sudut <stem>-<view>.png
          const out: { view: string; png: string; renderMs: number; report: RenderResult["report"] }[] = [];
          for (const v of viewNames) {
            const t0 = Date.now();
            const rr = await renderScene(ev.renderParts, {
              ...base,
              az: VIEWS[v]!.az,
              el: VIEWS[v]!.el,
            });
            const vpng = basePng.replace(/\.png$/, `-${v}.png`);
            await fs.promises.writeFile(safeProjectPath(ctx.workspacePath, vpng), rr.png);
            out.push({ view: v, png: vpng, renderMs: Date.now() - t0, report: rr.report });
          }
          log.info({ path: rel, views: viewNames.join(",") }, "sculpt multi-view rendered");
          return {
            result: {
              path: rel,
              views: out,
              ...(strategyNote ? { profile: strategyNote } : {}),
              clay: args.clay === true,
              ...(probe
                ? {
                    probed: true,
                    note: "probe: render sementara di _probes/ (tidak tampil di Files, otomatis dibersihkan saat aset final disimpan) — panggil ulang tanpa probe untuk menyimpan PNG sudut secara permanen",
                  }
                : {}),
              renderMs: Date.now() - rt0,
            },
          };
        }
        const rr = await renderScene(ev.renderParts, {
          ...base,
          az: camAz,
          el: camEl,
        });
        await fs.promises.writeFile(safeProjectPath(ctx.workspacePath, basePng), rr.png);
        log.info({ path: rel, w: rr.w, h: rr.h, clay: args.clay === true }, "sculpt re-rendered");
        return {
          result: {
            path: rel,
            png: basePng,
            w: rr.w,
            h: rr.h,
            clay: args.clay === true,
            // D210: report render (kamera/lights/quality) utk audit.
            report: rr.report,
            ...(strategyNote ? { profile: strategyNote } : {}),
            ...(probe
              ? {
                  probed: true,
                  note: "probe: render sementara di _probes/ (tidak tampil di Files, otomatis dibersihkan saat aset final disimpan) — panggil ulang tanpa probe untuk menyimpan PNG secara permanen",
                }
              : {}),
            // D201: durasi render (ms, wall-clock).
            renderMs: Date.now() - rt0,
          },
        };
      } catch (err) {
        return { result: { error: err instanceof Error ? err.message : String(err) }, isError: true };
      }
    },
  });
  // D215 (RENDER-KERNEL fase 6, spec P2): bake stylized deterministik.
  // Menulis artefak DERIVATIF terpisah dari GLB kanonik (spec 12.4:
  // editable source vs baked texture): <stem>-baked.glb = glTF unlit
  // (KHR_materials_unlit) + satu tekstur atlas — siap mobile AR /
  // engine tanpa pipeline cahaya. Rest pose, statis (tanpa rig/pose).
  registry.register({
    name: "asset3d_bake",
    description:
      "Bake stylized lighting (kernel v4: diffuse of key/fill/rim + key shadow + ambient hemisphere x raycast AO + emissive; NO specular) from an existing .sculpt file into <stem>-baked.glb — a KHR_materials_unlit glTF with one texture atlas, ready for mobile AR or engines without a lighting pipeline. Deterministic and separate from the editable <stem>.glb. Transparent parts (alpha < 1) are skipped like the PNG render; baked metal loses its specular highlight (stylized matte). Invalidation hash covers geometry, materials, lights, canonical camera az/el, resolution, padding and ray count. Options: resolution (atlas side, default 512), padding (dilation 0-8, default 2), aoRays (8/16/24/32, default 24), camAz/camEl (canonical view angle for camera-space lights, default 35/18 — world lights ignore this).",
    parameters: z.object({
      path: z.string().min(1).describe("path relatif workspace file .sculpt"),
      resolution: z.number().int().min(64).max(4096).optional().describe("sisi atlas (default 512)"),
      padding: z.number().int().min(0).max(8).optional().describe("iterasi dilasi tepi (default 2)"),
      aoRays: z.union([z.literal(8), z.literal(16), z.literal(24), z.literal(32)]).optional().describe("jumlah ray AO per sampel (default 24)"),
      camAz: z.number().min(-360).max(360).optional().describe("azimuth kamera kanonik utk light kamera (default 35)"),
      camEl: z.number().min(-90).max(90).optional().describe("elevasi kamera kanonik (default 18)"),
    }),
    approvalPolicy: (args: { path: string }) => sculptPrefix(args.path.replace(/\\/g, "/")),
    handler: async (
      args: { path: string; resolution?: number; padding?: number; aoRays?: 8 | 16 | 24 | 32; camAz?: number; camEl?: number },
      ctx,
    ) => {
      const rel = args.path.replace(/\\/g, "/");
      if (!rel.toLowerCase().endsWith(".sculpt")) {
        return { result: { error: "path harus berakhiran .sculpt" }, isError: true };
      }
      const abs = safeProjectPath(ctx.workspacePath, rel);
      let source: string;
      try {
        source = await fs.promises.readFile(abs, "utf-8");
      } catch {
        return { result: { error: `file tidak ditemukan: ${rel}` }, isError: true };
      }
      const parsed = parseSculpt(source);
      if (!parsed.doc) {
        return { result: { error: "sculpt invalid: perbaiki file dengan asset3d_eval dulu" }, isError: true };
      }
      try {
        const ev = await evalSculpt(parsed.doc as SculptDoc);
        const t0 = Date.now();
        const bake = bakeScene(ev.parts, {
          ...(args.resolution ? { resolution: args.resolution } : {}),
          ...(args.padding !== undefined ? { padding: args.padding } : {}),
          ...(args.aoRays ? { aoRays: args.aoRays } : {}),
          ...(args.camAz !== undefined ? { camAz: args.camAz } : {}),
          ...(args.camEl !== undefined ? { camEl: args.camEl } : {}),
        });
        const baked = rel.replace(/\.sculpt$/i, "-baked.glb");
        const glbBytes = writeBakedGlb(bake, ev.title);
        await fs.promises.writeFile(safeProjectPath(ctx.workspacePath, baked), glbBytes);
        log.info({ path: rel, baked, parts: bake.parts.length, res: bake.report.atlas.size }, "sculpt baked");
        return {
          result: {
            path: rel,
            baked,
            parts: bake.parts.length,
            report: bake.report,
            bytes: glbBytes.length,
            bakeMs: Date.now() - t0,
          },
        };
      } catch (err) {
        return { result: { error: err instanceof Error ? err.message : String(err) }, isError: true };
      }
    },
  });
}
