"use client";
// P2-QUA-1 (split dari DesignCanvas.tsx): operasi struktural pada
// DesignFile — clipboard (copy/paste), group/ungroup, reparent (drag-drop
// layers + auto-parent saat drop), create shape, delete subtree, background
// frame. Pola PLAN + APPLY: plan dihitung SINKRON dari data live (id baru,
// bbox, dsb) karena updater React setState dijalankan deferred — caller
// butuh id seleksi baru SEBELUM mutate jalan. APPLY memutasi file hasil
// clone milik mutate(). PURE relatif DOM/React → teruji __tests__/ops.test.ts.
import type { DesignFile, DesignPage, DesignShape } from "@yuika/core/design";
import {
  R,
  canvasPos,
  findContainer,
  hasChildren,
  isDescendantOf,
  type Tool,
} from "./geometry";

// ── D92: clipboard internal copy/paste (lintas file dalam satu tab) ────────

type ClipData = { shapes: DesignShape[]; parentId: string | null };
let CLIP: ClipData | null = null;

/** Keyboard handler butuh tahu ada isi clipboard (Ctrl+V enable). */
export function getClip(): ClipData | null {
  return CLIP;
}

/** Salin subtree shape terpilih (top-level only). Koordinat top-level
 *  disimpan ABSOLUT agar paste bisa ke parent mana pun. */
export function copySelection(page: DesignPage, sel: Set<string>): void {
  if (sel.size === 0) return;
  const tops = [...sel].filter((id) => {
    const s = page.shapes[id];
    return s && (!s.parentId || !sel.has(s.parentId));
  });
  if (!tops.length) return;
  const nodes: DesignShape[] = [];
  const walk = (id: string): void => {
    const s = page.shapes[id];
    if (!s) return;
    const c = JSON.parse(JSON.stringify(s)) as DesignShape;
    if (!c.parentId || tops.includes(id)) {
      const abs = canvasPos(s, page);
      c.x = R(abs.x);
      c.y = R(abs.y);
    }
    nodes.push(c);
    if (hasChildren(s)) for (const ch of s.children) walk(ch);
  };
  tops.forEach(walk);
  CLIP = {
    shapes: nodes,
    parentId: page.shapes[tops[0]!]?.parentId ?? null,
  };
}

/** PLAN paste: id baru semua node (deterministik dari clipboard saja) +
 *  daftar top-level baru → jadi seleksi. null = clipboard kosong. */
export function pastePlan(): {
  idMap: Map<string, string>;
  tops: string[];
} | null {
  const clip = CLIP;
  if (!clip) return null;
  const idMap = new Map<string, string>();
  for (const n of clip.shapes) idMap.set(n.id, crypto.randomUUID());
  const tops = clip.shapes.filter(
    (s) => !s.parentId || !clip.shapes.some((p) => p.id === s.parentId),
  );
  return { idMap, tops: tops.map((t) => idMap.get(t.id)!) };
}

/** APPLY paste: +16/+16 offset, id dari plan, parent asli dipertahankan
 *  bila masih ada. */
export function applyPaste(
  f: DesignFile,
  pageId: string,
  plan: { idMap: Map<string, string>; tops: string[] },
): void {
  const clip = CLIP;
  if (!clip) return;
  const pg = f.pages.find((p) => p.id === pageId);
  if (!pg) return;
  const parentOk =
    clip.parentId &&
    pg.shapes[clip.parentId] &&
    hasChildren(pg.shapes[clip.parentId]!)
      ? clip.parentId
      : null;
  const parAbs = parentOk ? canvasPos(pg.shapes[parentOk]!, pg) : null;
  for (const n of clip.shapes) {
    const c = JSON.parse(JSON.stringify(n)) as DesignShape;
    c.id = plan.idMap.get(n.id)!;
    c.parentId = n.parentId ? (plan.idMap.get(n.parentId) ?? null) : null;
    // FIX (ditemukan unit test P2-QUA-1): array children frame/group WAJIB
    // ikut di-remap — kode asli DesignCanvas membiarkan id anak lama,
    // sehingga frame hasil paste menunjuk shape LAMA (dan anak baru jadi
    // yatim: parentId benar tapi tak terdaftar di children parent).
    if (hasChildren(c))
      c.children = c.children.map((ch) => plan.idMap.get(ch) ?? ch);
    if (!c.parentId) {
      c.x = R(c.x + 16);
      c.y = R(c.y + 16);
      if (parentOk && parAbs) {
        c.parentId = parentOk;
        c.x = R(c.x - parAbs.x);
        c.y = R(c.y - parAbs.y);
      }
    }
    pg.shapes[c.id] = c;
  }
  for (const t of plan.tops) {
    const c = pg.shapes[t];
    if (!c) continue;
    if (c.parentId) {
      const par = pg.shapes[c.parentId];
      if (par && hasChildren(par)) par.children.push(c.id);
    } else pg.roots.push(c.id);
  }
}

/** PLAN group: id baru, anak-anak (>=2, valid), parent tujuan, bbox absolut. */
export function groupPlan(
  page: DesignPage,
  sel: Set<string>,
): {
  gid: string;
  ids: string[];
  parent: string | null;
  bbox: { x: number; y: number; width: number; height: number };
  count: number;
} | null {
  if (sel.size < 2) return null;
  const ids = [...sel].filter((id) => page.shapes[id]);
  if (ids.length < 2) return null;
  const parent = page.shapes[ids[0]!]?.parentId ?? null;
  let bx = Infinity,
    by = Infinity,
    bx2 = -Infinity,
    by2 = -Infinity;
  for (const id of ids) {
    const s = page.shapes[id]!;
    const abs = canvasPos(s, page);
    bx = Math.min(bx, abs.x);
    by = Math.min(by, abs.y);
    bx2 = Math.max(bx2, abs.x + s.width);
    by2 = Math.max(by2, abs.y + s.height);
  }
  return {
    gid: crypto.randomUUID(),
    ids,
    parent,
    bbox: { x: R(bx), y: R(by), width: R(bx2 - bx), height: R(by2 - by) },
    count: Object.values(page.shapes).filter((s) => s.type === "group").length + 1,
  };
}

/** APPLY group (Ctrl+G): gabungkan seleksi jadi satu group — anak boleh
 *  beda parent (semua dinaikkan/diturunkan ke parent anak pertama,
 *  koordinat dikonversi). Group = wadah tanpa visual; urut z mengikuti
 *  array parent (belakang → depan). */
export function applyGroup(
  f: DesignFile,
  pageId: string,
  plan: NonNullable<ReturnType<typeof groupPlan>>,
): void {
  const pg = f.pages.find((p) => p.id === pageId);
  if (!pg) return;
  const { gid, ids, parent, bbox, count } = plan;
  pg.shapes[gid] = {
    id: gid,
    name: `Group ${count}`,
    type: "group",
    x: bbox.x,
    y: bbox.y,
    width: bbox.width,
    height: bbox.height,
    fills: [{ color: "#000000", opacity: 0 }],
    parentId: parent,
    children: [],
  };
  const arrOf = (s: DesignShape): string[] =>
    s.parentId &&
    pg.shapes[s.parentId] &&
    hasChildren(pg.shapes[s.parentId]!)
      ? (pg.shapes[s.parentId] as { children: string[] }).children
      : pg.roots;
  const selIds = new Set(ids);
  const order = [
    ...(parent && pg.shapes[parent] && hasChildren(pg.shapes[parent]!)
      ? (pg.shapes[parent] as { children: string[] }).children
      : pg.roots),
  ].filter((id) => selIds.has(id));
  for (const id of order) {
    const s = pg.shapes[id];
    if (!s) continue;
    const abs = canvasPos(s, pg);
    const arr = arrOf(s);
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1);
    s.parentId = gid;
    s.x = R(abs.x - bbox.x);
    s.y = R(abs.y - bbox.y);
    (pg.shapes[gid] as { children: string[] }).children.push(id);
  }
  const parr =
    parent && pg.shapes[parent] && hasChildren(pg.shapes[parent]!)
      ? (pg.shapes[parent] as { children: string[] }).children
      : pg.roots;
  parr.push(gid);
}

/** PLAN ungroup: id group + anak-anaknya. null = bukan seleksi group tunggal. */
export function ungroupPlan(
  page: DesignPage,
  sel: Set<string>,
): { gid: string; kids: string[] } | null {
  if (sel.size !== 1) return null;
  const g = page.shapes[[...sel][0]!];
  if (!g || g.type !== "group") return null;
  return { gid: g.id, kids: [...g.children] };
}

/** APPLY ungroup (Ctrl+Shift+G): bongkar group — anak naik ke parent group
 *  (koordinat dikonversi, posisi z tepat setelah group), group dihapus. */
export function applyUngroup(
  f: DesignFile,
  pageId: string,
  plan: { gid: string; kids: string[] },
): void {
  const pg = f.pages.find((p) => p.id === pageId);
  if (!pg) return;
  const grp = pg.shapes[plan.gid];
  if (!grp || grp.type !== "group") return;
  const arr =
    grp.parentId &&
    pg.shapes[grp.parentId] &&
    hasChildren(pg.shapes[grp.parentId]!)
      ? (pg.shapes[grp.parentId] as { children: string[] }).children
      : pg.roots;
  const gi = arr.indexOf(grp.id);
  if (gi >= 0) arr.splice(gi, 1);
  for (const k of plan.kids) {
    const c = pg.shapes[k];
    if (!c) continue;
    c.parentId = grp.parentId;
    c.x = R(c.x + grp.x);
    c.y = R(c.y + grp.y);
    if (gi >= 0) arr.splice(gi + 1, 0, k);
    else arr.push(k);
  }
  delete pg.shapes[grp.id];
}

/** D92 (#3): reparent eksplisit (drag & drop layers panel). Guard: target
 *  bukan diri sendiri / descendant-nya, dan target punya children. */
export function applyReparent(
  f: DesignFile,
  pageId: string,
  sid: string,
  parentId: string | null,
): void {
  const pg = f.pages.find((p) => p.id === pageId);
  if (!pg) return;
  const s = pg.shapes[sid];
  if (!s) return;
  if (parentId && (parentId === sid || isDescendantOf(pg, sid, parentId)))
    return;
  if (parentId && !(pg.shapes[parentId] && hasChildren(pg.shapes[parentId]!)))
    return;
  const abs = canvasPos(s, pg);
  if (s.parentId) {
    const par = pg.shapes[s.parentId];
    if (par && hasChildren(par))
      par.children = par.children.filter((c) => c !== sid);
  } else {
    pg.roots = pg.roots.filter((r) => r !== sid);
  }
  if (parentId) {
    const np = pg.shapes[parentId];
    if (np && hasChildren(np)) {
      const npAbs = canvasPos(np, pg);
      s.parentId = parentId;
      s.x = R(abs.x - npAbs.x);
      s.y = R(abs.y - npAbs.y);
      np.children.push(sid);
    }
  } else {
    s.parentId = null;
    s.x = R(abs.x);
    s.y = R(abs.y);
    pg.roots.push(sid);
  }
}

/** D92 (#4): auto-parent saat drop — shape masuk frame/group yang
 *  mengandung pusatnya (tidak termasuk dirinya + subtree-nya); keluar dari
 *  semua frame → naik ke root. Koordinat dikonversi relatif parent baru. */
export function applyAutoReparent(
  f: DesignFile,
  pageId: string,
  ids: Iterable<string>,
): void {
  const pg = f.pages.find((p) => p.id === pageId);
  if (!pg) return;
  const excl = new Set<string>();
  const addSub = (id: string): void => {
    excl.add(id);
    const s = pg.shapes[id];
    if (s && hasChildren(s)) for (const c of s.children) addSub(c);
  };
  for (const id of ids) addSub(id);
  const targets: Array<{ id: string; parent: string | null }> = [];
  for (const id of ids) {
    const s = pg.shapes[id];
    if (!s) continue;
    const abs = canvasPos(s, pg);
    const cont = findContainer(pg, abs.x + s.width / 2, abs.y + s.height / 2, excl);
    const want = cont ? cont.id : null;
    if (s.parentId !== want) targets.push({ id, parent: want });
  }
  for (const t of targets) applyReparent(f, pageId, t.id, t.parent);
}

/** D92 (#9): buat shape baru (frame/rect/circle/text) — di dalam frame
 *  penampung (pusat bbox) → jadi anak frame, koordinat relatif. */
export function applyCreateShape(
  f: DesignFile,
  pageId: string,
  type: Exclude<Tool, "select">,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string | undefined,
): void {
  const pg = f.pages.find((p) => p.id === pageId);
  if (!pg) return;
  const cont = findContainer(pg, x + width / 2, y + height / 2, new Set());
  const contAbs = cont ? canvasPos(cont, pg) : null;
  const id = crypto.randomUUID();
  const base = {
    id,
    name: `${type} ${Object.keys(pg.shapes).length + 1}`,
    x: R(contAbs ? x - contAbs.x : x),
    y: R(contAbs ? y - contAbs.y : y),
    width: R(width),
    height: R(height),
    fills: [{ color: type === "frame" ? "#16161c" : "#2c2c34", opacity: 1 }],
    parentId: cont ? cont.id : null,
  };
  pg.shapes[id] =
    type === "text"
      ? {
          ...base,
          type: "text",
          text: text!,
          fontSize: 16,
          color: "#f4f4f5",
        }
      : type === "circle"
        ? { ...base, type: "circle" }
        : type === "frame"
          ? { ...base, type: "frame", children: [], isScreen: !cont }
          : { ...base, type: "rect" };
  if (cont) {
    const par = pg.shapes[cont.id];
    if (par && hasChildren(par)) par.children.push(id);
    else pg.roots.push(id);
  } else pg.roots.push(id);
}

/** Hapus seleksi + subtree (frame dibongkar anak-anaknya) + bersihkan
 *  referensi anak di frame lain. */
export function applyDeleteSelection(
  f: DesignFile,
  pageId: string,
  sel: Set<string>,
): void {
  const pg = f.pages.find((p) => p.id === pageId);
  if (!pg) return;
  const rm: string[] = [];
  const walk = (id: string) => {
    rm.push(id);
    const s = pg.shapes[id];
    if (s?.type === "frame") for (const c of s.children) walk(c);
  };
  for (const id of sel) walk(id);
  for (const id of rm) delete pg.shapes[id];
  pg.roots = pg.roots.filter((r) => !rm.includes(r));
  for (const s of Object.values(pg.shapes))
    if (s.type === "frame")
      s.children = s.children.filter((c) => !rm.includes(c));
}

/** D92 (#12): jadikan src image sebagai background frame (fills[0].image). */
export function setFrameBackground(
  f: DesignFile,
  pageId: string,
  frameId: string,
  src: string,
): void {
  const pg = f.pages.find((p) => p.id === pageId);
  const fr = pg?.shapes[frameId];
  if (fr && hasChildren(fr)) {
    fr.fills = [
      {
        ...(fr.fills[0] ?? { color: "#16161c", opacity: 1 }),
        image: src,
      },
    ];
  }
}
