// @yuika/sculpt, D173: parser DSL `.sculpt` (line-statement grammar).
// Grammar (per baris; '#' di awal baris/inline = komentar; indentasi bebas):
//   scene "Title"
//   render w=960 h=720 bg="#f4f6f8" az=35 el=18 gap=0.1   (bare options)
//   light key az=45 el=30 int=1.2 color="#ffe9c4"       (D182: slot
//         key/fill/rim/ambient; field opsional, default kamera-relatif)
//   part NAME = term (+ | - | * term)*        # boolean inline
//     + term                                   # continuation baris baru
//     mat color="#cfd4da" metal=0.7 rough=0.3 emissive="#000000" alpha=1 name="steel"
//     pivot 0 0.6 0                            (atau x=.. y=.. z=..)
//     parent otherPart | none
//     bevel 0.05                              (D197: chamfer 45° semua
//         tepi, box/cyl axis-aligned saja, SETELAH boolean part)
//   joint ID parent=part child=part [axis=x|y|z] [min=deg] [max=deg]
//         [x=.. y=.. z=..]                      (D196: metadata rig;
//         TANPA efek geometri — diekspor sebagai node GLB + extras)
//   term := primOrRef(args) (. op(args))*     # expression pakai kurung
// Semua pesan error ENGLISH (dibaca persona). Grammar DIREKA SENDIRI
// (clean-room): pipe-DSL hanya referensi konseptual, sintaks & naming Yuika.
import {
  type ArgValue,
  type ExprNode,
  LIGHT_SLOTS,
  type LightDef,
  type LightSlot,
  type MatAttr,
  type AnimDef,
  type AnimProp,
  type KeyDef,
  MATERIAL_PRESETS,
  TEX_PATTERNS,
  KEY_EASE_MODES,
  type TexDef,
  type TexPattern,
  type ParseIssue,
  type ParseResult,
  type Pt2,
  PRIMITIVES,
  RESERVED_KEYWORDS,
  TERM_OPS,
  type TermNode,
  type Vec3,
} from "./model.js";

type TokType = "ident" | "number" | "color" | "string" | "punct";
interface Tok {
  type: TokType;
  value: string;
}

const PUNCT = new Set(["(", ")", ",", "=", ".", "+", "-", "*", "[", "]"]);
const BOOL_OPS = new Set(["+", "-", "*"]);

function tokenize(line: string, lineNo: number): Tok[] | { error: string } {
  const toks: Tok[] = [];
  let i = 0;
  const s = line;
  while (i < s.length) {
    const ch = s[i];
    if (ch === undefined) break;
    if (ch === " " || ch === "\t" || ch === "\r") {
      i++;
      continue;
    }
    if (ch === "#") break; // sisa '#' inline = komentar (warna sudah diganti scanColors)
    if (ch === '"') {
      let j = i + 1;
      while (j < s.length && s[j] !== '"') j++;
      if (s[j] === undefined) return { error: `unterminated string (missing closing ")` };
      toks.push({ type: "string", value: s.slice(i + 1, j) });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < s.length && /[A-Za-z0-9_]/.test(s[j] ?? "")) j++;
      toks.push({ type: "ident", value: s.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch) || ((ch === "-" || ch === "+" || ch === ".") && /[0-9]/.test(s[i + 1] ?? ""))) {
      let j = i;
      if (s[j] === "-" || s[j] === "+") j++;
      while (j < s.length && /[0-9]/.test(s[j] ?? "")) j++;
      if (s[j] === ".") {
        j++;
        while (j < s.length && /[0-9]/.test(s[j] ?? "")) j++;
      }
      if (s[j] === "e" || s[j] === "E") {
        let k = j + 1;
        if (s[k] === "-" || s[k] === "+") k++;
        if (/[0-9]/.test(s[k] ?? "")) {
          j = k;
          while (j < s.length && /[0-9]/.test(s[j] ?? "")) j++;
        }
      }
      toks.push({ type: "number", value: s.slice(i, j) });
      i = j;
      continue;
    }
    if (PUNCT.has(ch)) {
      toks.push({ type: "punct", value: ch });
      i++;
      continue;
    }
    return { error: `unexpected character "${ch}"` };
  }
  return toks;
}

/** Pre-pass: ganti token `#hex` menjadi tok color (ident '#' tidak muncul
 *  karena tokenizer skip '#' — kita scan manual token setelah '=' / '(' ,
 *  yang berbentuk "ident hex penuh" seperti cfd4da). Sederhana & deterministik:
 *  warna SELALU ditulis `color=#cfd4da` / `emissive=#000` / `bg=#f4f6f8`. */
function scanColors(line: string): string {
  return line.replace(/=\s*#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g, (_m, hex) => `=__COLOR_${hex}__`);
}

interface ParserState {
  toks: Tok[];
  pos: number;
}

function peek(st: ParserState): Tok | undefined {
  return st.toks[st.pos];
}
function next(st: ParserState): Tok | undefined {
  return st.toks[st.pos++];
}

function parseValue(st: ParserState, lineNo: number): { value?: ArgValue; error?: string } {
  const t = next(st);
  if (!t) return { error: "expected a value" };
  if (t.type === "number") {
    const n = Number(t.value);
    if (!Number.isFinite(n)) return { error: `invalid number "${t.value}"` };
    return { value: n };
  }
  if (t.type === "color") return { value: t.value };
  if (t.type === "string") return { value: t.value };
  if (t.type === "ident") {
    if (t.value === "true") return { value: true };
    if (t.value === "false") return { value: false };
    if (t.value === "none") return { value: null };
    return { value: t.value }; // bareword: face / axis / nama part utk on()
  }
  if (t.type === "punct" && t.value === "[") {
    const pts: Pt2[] = [];
    for (;;) {
      const t2 = peek(st);
      if (!t2) return { error: "unterminated point list (missing ])" };
      if (t2.type === "punct" && t2.value === "]") {
        next(st);
        break;
      }
      if (t2.type === "punct" && t2.value === ",") {
        next(st);
        continue;
      }
      if (!(t2.type === "punct" && t2.value === "[")) {
        return { error: "point list must be [[x, y], [x, y], ...]" };
      }
      next(st);
      const a = next(st);
      if (a?.type !== "number") return { error: "point list must be [[x, y], ...] with numbers" };
      const comma = next(st);
      if (!(comma?.type === "punct" && comma.value === ",")) {
        return { error: "point must be exactly two numbers [x, y]" };
      }
      const b = next(st);
      if (b?.type !== "number") return { error: "point must be exactly two numbers [x, y]" };
      const close = next(st);
      if (!(close?.type === "punct" && close.value === "]")) {
        return { error: "point must be exactly two numbers [x, y]" };
      }
      pts.push([Number(a.value), Number(b.value)]);
    }
    if (pts.length === 0) return { error: "point list must not be empty" };
    return { value: pts };
  }
  return { error: `expected a value, got "${t.value}"` };
}

function parseArgs(st: ParserState, lineNo: number): { args?: Record<string, ArgValue>; error?: string } {
  const t = next(st);
  if (!(t?.type === "punct" && t.value === "(")) return { error: `expected "(" after name (got ${t ? `"${t.value}"` : "end of line"})` };
  const args: Record<string, ArgValue> = {};
  const positional: ArgValue[] = [];
  let named = false;
  for (;;) {
    const t2 = peek(st);
    if (!t2) return { error: 'missing ")"' };
    if (t2.type === "punct" && t2.value === ")") {
      next(st);
      break;
    }
    if (t2.type === "punct" && t2.value === ",") {
      next(st);
      continue;
    }
    // named?
    if (t2.type === "ident" && st.toks[st.pos + 1]?.type === "punct" && st.toks[st.pos + 1]?.value === "=") {
      named = true;
      const name = t2.value;
      next(st);
      next(st); // '='
      const v = parseValue(st, lineNo);
      if (v.error) return { error: v.error };
      if (args[name] !== undefined) return { error: `duplicate argument "${name}"` };
      args[name] = v.value as ArgValue;
      continue;
    }
    if (named) return { error: "positional argument cannot follow a named argument" };
    const v = parseValue(st, lineNo);
    if (v.error) return { error: v.error };
    positional.push(v.value as ArgValue);
  }
  // positional → key a, b, c... (urutan deklaratif per op/primitive)
  const keys = ["a", "b", "c", "d", "e", "f"];
  for (let i = 0; i < positional.length; i++) {
    const k = keys[i];
    if (!k) return { error: "too many positional arguments (max 6)" };
    args[k] = positional[i] as ArgValue;
  }
  return { args };
}

/** Statement bare-args (mat/pivot/render): `name=value` dipisah spasi;
 *  pivot juga menerima posisi murni `pivot 0 0.6 0` (→ slot a, b, c). */
function parseBareArgs(st: ParserState, lineNo: number): { args?: Record<string, ArgValue>; error?: string } {
  const args: Record<string, ArgValue> = {};
  const positional: ArgValue[] = [];
  const keys = ["a", "b", "c", "d", "e", "f"];
  for (;;) {
    const t = peek(st);
    if (!t) break;
    if (t.type === "ident" && st.toks[st.pos + 1]?.type === "punct" && st.toks[st.pos + 1]?.value === "=") {
      const name = t.value;
      next(st);
      next(st);
      const v = parseValue(st, lineNo);
      if (v.error) return { error: v.error };
      if (args[name] !== undefined) return { error: `duplicate option "${name}"` };
      args[name] = v.value as ArgValue;
      continue;
    }
    const v = parseValue(st, lineNo);
    if (v.error) return { error: v.error };
    if (Object.keys(args).length > 0) {
      return { error: "positional values cannot follow named options" };
    }
    positional.push(v.value as ArgValue);
  }
  for (let i = 0; i < positional.length; i++) {
    const k = keys[i];
    if (!k) return { error: "too many positional values (max 6)" };
    args[k] = positional[i] as ArgValue;
  }
  return { args };
}

function parseTerm(st: ParserState, lineNo: number): { term?: TermNode; error?: string } {
  const head = next(st);
  if (head?.type !== "ident") return { error: `expected a primitive or part reference (got ${head ? `"${head.value}"` : "nothing"})` };
  if ((RESERVED_KEYWORDS as readonly string[]).includes(head.value)) {
    return { error: `"${head.value}" is planned for a future version and not yet available` };
  }
  const isPrim = (PRIMITIVES as readonly string[]).includes(head.value);
  // primitif: prim(args); referensi part: TANPA kurung, langsung postfix.
  let args: Record<string, ArgValue> = {};
  if (isPrim) {
    const a = parseArgs(st, lineNo);
    if (a.error) return { error: a.error };
    args = a.args ?? {};
  } else {
    const t = peek(st);
    if (t?.type === "punct" && t.value === "(") {
      return { error: `part reference "${head.value}" takes no parentheses — use it directly, e.g. ${head.value}.move(0, 1, 0)` };
    }
  }
  const term: TermNode = {
    head: isPrim
      ? { kind: "prim", prim: head.value, args, line: lineNo }
      : { kind: "ref", name: head.value, line: lineNo },
    ops: [],
  };
  // postfix: . op(args)
  for (;;) {
    const t = peek(st);
    if (!(t?.type === "punct" && t.value === ".")) break;
    next(st);
    const opName = next(st);
    if (opName?.type !== "ident") return { error: `expected an operation name after "."` };
    if ((RESERVED_KEYWORDS as readonly string[]).includes(opName.value)) {
      return { error: `"${opName.value}" is planned for a future version and not yet available` };
    }
    if (!(TERM_OPS as readonly string[]).includes(opName.value)) {
      return { error: `unknown operation ".${opName.value}" (available: ${TERM_OPS.join(", ")})` };
    }
    const oa = parseArgs(st, lineNo);
    if (oa.error) return { error: `.${opName.value}(): ${oa.error}` };
    term.ops.push({ op: opName.value, args: oa.args ?? {}, line: lineNo });
  }
  return { term };
}

function parseExprRest(st: ParserState, lineNo: number): { rest?: ExprNode["rest"]; error?: string } {
  const rest: ExprNode["rest"] = [];
  for (;;) {
    const t = peek(st);
    if (t?.type === "punct" && BOOL_OPS.has(t.value)) {
      next(st);
      const r = parseTerm(st, lineNo);
      if (r.error) return { error: r.error };
      rest.push({ op: t.value as "+" | "-" | "*", term: r.term as TermNode });
      continue;
    }
    break;
  }
  return { rest };
}

function numArg(args: Record<string, ArgValue>, key: string, pos: number, def: number): number | { error: string } {
  const __slot = ["a", "b", "c", "d", "e", "f"][pos] ?? "z";
  const v = args[key] ?? args[__slot];
  if (v === undefined) return def;
  if (typeof v !== "number") return { error: `"${key}" must be a number` };
  return v;
}

export function parseSculpt(source: string): ParseResult {
  const issues: ParseIssue[] = [];
  const lines = source.split(/\r?\n/);
  let title: string | undefined;
  const render: Record<string, ArgValue> = {};
  const parts: {
    name: string;
    line: number;
    expr?: ExprNode;
    mat?: MatAttr;
    pivot?: Vec3;
    parent?: string;
    bevel?: { w: number; line: number };
    blend?: { r: number; line: number };
    uvMode?: "planar" | "box";
    tex?: TexDef;
  }[] = [];
  // D219: track anim aktif (header `anim`) — baris `key` menempel di sini.
  const anims: {
    name: string;
    part: string;
    prop: AnimProp;
    keys: KeyDef[];
    line: number;
  }[] = [];
  let currentAnim: (typeof anims)[number] | null = null;
  const lights: LightDef[] = [];
  const joints: import("./model.js").JointDef[] = [];
  // D200: pose statis (variant) — validasi joint ada di fase semantik.
  const poses: import("./model.js").PoseDef[] = [];
  let current: (typeof parts)[number] | undefined;

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    if (rawLine.trim() === "" || rawLine.trim().startsWith("#")) return;
    const line = scanColors(rawLine).trim();
    const t = tokenize(line, lineNo);
    if ("error" in t) {
      issues.push({ line: lineNo, message: t.error });
      return;
    }
    // ubah pseudo-token __COLOR_hex__ → color
    const toks: Tok[] = t.map((tok) => {
      if (tok.type === "ident" && /^__COLOR_[0-9a-fA-F]{3,6}__$/.test(tok.value)) {
        return { type: "color" as TokType, value: `#${tok.value.slice(8, -2)}` };
      }
      return tok;
    });
    const st: ParserState = { toks, pos: 0 };
    const first = next(st);
    if (!first) {
      issues.push({ line: lineNo, message: "expected a statement, got an empty line" });
      return;
    }
    // continuation boolean (+/-/*) di awal baris — dicek SEBELUM syarat ident.
    if (first.type === "punct" && BOOL_OPS.has(first.value)) {
      if (!current?.expr) {
        issues.push({ line: lineNo, message: `"${first.value}" continues a shape expression, but no part is open` });
        return;
      }
      const r = parseTerm(st, lineNo);
      if (r.error) {
        issues.push({ line: lineNo, message: r.error });
        return;
      }
      current.expr.rest.push({ op: first.value as "+" | "-" | "*", term: r.term as TermNode });
      return;
    }
    if (first.type !== "ident") {
      issues.push({
        line: lineNo,
        message: `expected a statement (part / scene / render / mat / pivot / parent / joint / light), got "${first.value}"`,
      });
      return;
    }
    const kw = first.value;
    if (kw === "scene") {
      const v = next(st);
      if (v?.type !== "string") {
        issues.push({ line: lineNo, message: `scene expects a quoted title, e.g. scene "Orin Bot"` });
        return;
      }
      title = v.value;
      return;
    }
    if (kw === "render") {
      const a = parseBareArgs(st, lineNo);
      if (a.error) {
        issues.push({ line: lineNo, message: `render: ${a.error}` });
        return;
      }
      for (const [k, v] of Object.entries(a.args ?? {})) {
        if (!["w", "h", "bg", "az", "el", "gap", "profile"].includes(k)) {
          issues.push({
            line: lineNo,
            message: `unknown render option "${k}" (available: w, h, bg, az, el, gap, profile)`,
          });
          continue;
        }
        if (k === "profile" ? (typeof v !== "string" || !["auto", "iso", "closeup", "interior"].includes(v)) : k === "bg" ? typeof v !== "string" : typeof v !== "number") {
          issues.push({
            line: lineNo,
            message:
              k === "profile"
                ? `render "profile" must be one of: auto, iso, closeup, interior`
                : `render "${k}" must be ${k === "bg" ? "a #rrggbb color" : "a number"}`,
          });
          continue;
        }
        render[k] = v;
      }
      return;
    }
    if (kw === "light") {
      const slotTok = next(st);
      if (slotTok?.type !== "ident" || !(LIGHT_SLOTS as readonly string[]).includes(slotTok.value)) {
        issues.push({
          line: lineNo,
          message: `light expects a slot: ${LIGHT_SLOTS.join(" / ")} (got ${slotTok ? `"${slotTok.value}"` : "nothing"})`,
        });
        return;
      }
      const slot = slotTok.value as LightSlot;
      if (lights.some((l) => l.slot === slot)) {
        issues.push({ line: lineNo, message: `duplicate light "${slot}" — one line per slot` });
        return;
      }
      const a = parseBareArgs(st, lineNo);
      if (a.error) {
        issues.push({ line: lineNo, message: `light: ${a.error}` });
        return;
      }
      const def: LightDef = { slot, line: lineNo };
      for (const [k, v] of Object.entries(a.args ?? {})) {
        if (k === "color") {
          if (typeof v !== "string" || !/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(v)) {
            issues.push({ line: lineNo, message: `light "color" must be a #rgb or #rrggbb color` });
            continue;
          }
          def.color = v;
        } else if (k === "az" || k === "el" || k === "int") {
          if (typeof v !== "number" || !Number.isFinite(v)) {
            issues.push({ line: lineNo, message: `light "${k}" must be a number` });
            continue;
          }
          if (k === "az" || k === "el") {
            if (k === "az" && (v < -360 || v > 360)) {
              issues.push({ line: lineNo, message: `light "az" must be -360..360 degrees` });
              continue;
            }
            if (k === "el" && (v < -90 || v > 90)) {
              issues.push({ line: lineNo, message: `light "el" must be -90..90 degrees` });
              continue;
            }
          } else if (v < 0 || v > 8) {
            issues.push({ line: lineNo, message: `light "int" must be 0..8` });
            continue;
          }
          if (k === "int") {
            def.int = v;
          } else {
            (def as { az?: number; el?: number })[k] = v;
          }
        } else if (k === "space") {
          // D206: kunci arah cahaya di world space (jendela/matahari
          // tidak ikut kamera — ulasan expert bagian 5).
          if (v !== "world" && v !== "camera") {
            issues.push({
              line: lineNo,
              message: `light "space" must be "world" or "camera"`,
            });
            continue;
          }
          def.space = v;
        } else {
          issues.push({
            line: lineNo,
            message: `unknown light option "${k}" (available: az, el, int, color, space)`,
          });
        }
      }
      // D206: world-space light tanpa az/el eksplisit = ambigu —
      // ditolak (default kamera-relatif tetap sah tanpa space).
      if (def.space === "world" && (def.az === undefined || def.el === undefined)) {
        issues.push({
          line: lineNo,
          message: `light "${slot}" space=world requires explicit az and el`,
        });
        return;
      }
      lights.push(def);
      return;
    }
    if (kw === "anim") {
      // D219: `anim <name> part=<p> prop=rot|pos|scale` — header track;
      // key frame di baris `key` berikut (sebelum part/anim baru).
      const name = next(st);
      if (name?.type !== "ident") {
        issues.push({ line: lineNo, message: "anim expects a track name, e.g. anim spin part=lamp prop=rot" });
        return;
      }
      const a = parseBareArgs(st, lineNo);
      if (a.error) {
        issues.push({ line: lineNo, message: `anim: ${a.error}` });
        return;
      }
      const args = a.args ?? {};
      const part = typeof args.part === "string" ? args.part : undefined;
      const prop = typeof args.prop === "string" ? args.prop : undefined;
      if (part === undefined) {
        issues.push({ line: lineNo, message: `anim "${name.value}": missing part=<partName>` });
        return;
      }
      if (prop !== "rot" && prop !== "pos" && prop !== "scale") {
        issues.push({ line: lineNo, message: `anim "${name.value}": prop must be rot, pos, or scale (got "${prop ?? "nothing"}")` });
        return;
      }
      if (anims.some((x) => x.name === name.value)) {
        issues.push({ line: lineNo, message: `duplicate anim track name "${name.value}"` });
        return;
      }
      currentAnim = { name: name.value, part, prop, keys: [], line: lineNo };
      anims.push(currentAnim);
      return;
    }
    if (kw === "key") {
      // D219: `key <t> (x, y, z) [ease=linear|step]` — menempel di track anim
      // terakhir. Nilai ABSOLUT (rot derajat, pos/scale meter/factor).
      if (!currentAnim) {
        issues.push({ line: lineNo, message: `"key" appears before any "anim" statement` });
        return;
      }
      const tTok = next(st);
      if (tTok?.type !== "number" || !Number.isFinite(Number(tTok.value))) {
        issues.push({ line: lineNo, message: "key expects a time in seconds, e.g. key 0.5 (0, 45, 0)" });
        return;
      }
      const t = Number(tTok.value);
      const open = next(st);
      if (!(open?.type === "punct" && open.value === "(")) {
        issues.push({ line: lineNo, message: "key expects a (x, y, z) tuple, e.g. key 0.5 (0, 45, 0)" });
        return;
      }
      const value: Vec3 = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        if (i > 0) {
          const comma = next(st);
          if (!(comma?.type === "punct" && comma.value === ",")) {
            issues.push({ line: lineNo, message: "key tuple must be exactly three numbers (x, y, z)" });
            return;
          }
        }
        const num = next(st);
        if (num?.type !== "number" || !Number.isFinite(Number(num.value))) {
          issues.push({ line: lineNo, message: "key tuple must be exactly three numbers (x, y, z)" });
          return;
        }
        value[i] = Number(num.value);
      }
      const close = next(st);
      if (!(close?.type === "punct" && close.value === ")")) {
        issues.push({ line: lineNo, message: "key tuple must be exactly three numbers (x, y, z)" });
        return;
      }
      let ease: KeyDef["ease"] = "linear";
      const easeTok = peek(st);
      if (easeTok?.type === "ident" && st.toks[st.pos + 1]?.type === "punct" && st.toks[st.pos + 1]?.value === "=") {
        next(st);
        next(st);
        const v = next(st);
        if (v?.type !== "ident" || !(KEY_EASE_MODES as readonly string[]).includes(v.value)) {
          issues.push({ line: lineNo, message: `key ease must be "linear", "step", "in", "out" or "inout" (got "${v?.value ?? "nothing"}")` });
          return;
        }
        ease = v.value as KeyDef["ease"];
      }
      const last = currentAnim.keys[currentAnim.keys.length - 1];
      if (last !== undefined && t <= last.t) {
        issues.push({ line: lineNo, message: `key times must strictly increase (got ${t} after ${last.t})` });
        return;
      }
      if (t < 0) {
        issues.push({ line: lineNo, message: "key time must be >= 0 seconds" });
        return;
      }
      currentAnim.keys.push({ t, value, ease, line: lineNo });
      return;
    }
    if (kw === "part") {
      const name = next(st);
      if (name?.type !== "ident") {
        issues.push({ line: lineNo, message: `part expects a name (letters, digits, underscore), e.g. part body = ...` });
        return;
      }
      const eq = next(st);
      if (!(eq?.type === "punct" && eq.value === "=")) {
        issues.push({ line: lineNo, message: `part "${name.value}" must be followed by "=" and a shape expression` });
        return;
      }
      const term = parseTerm(st, lineNo);
      if (term.error) {
        issues.push({ line: lineNo, message: term.error });
        return;
      }
      const rest = parseExprRest(st, lineNo);
      if (rest.error) {
        issues.push({ line: lineNo, message: rest.error });
        return;
      }
      current = { name: name.value, line: lineNo, expr: { first: term.term as TermNode, rest: rest.rest ?? [] } };
      parts.push(current);
      currentAnim = null; // D219: part baru menutup track anim
      return;
    }
    if (kw === "mat") {
      if (!current) {
        issues.push({ line: lineNo, message: `"mat" appears before any "part" statement` });
        return;
      }
      const a = parseBareArgs(st, lineNo);
      if (a.error) {
        issues.push({ line: lineNo, message: `mat: ${a.error}` });
        return;
      }
      const m: MatAttr = {};
      const args = a.args ?? {};
      // D217: preset bahan — bareword pertama (`mat fabric color=...`)
      // atau named (`mat preset=fabric`). Override eksplisit menang.
      const presetName =
        typeof args.a === "string" && args.a !== "shadowonly"
          ? args.a
          : typeof args.preset === "string"
            ? args.preset
            : undefined;
      if (presetName !== undefined) {
        if (!MATERIAL_PRESETS[presetName]) {
          issues.push({
            line: lineNo,
            message: `unknown mat preset "${presetName}" (available: ${Object.keys(MATERIAL_PRESETS).join(", ")})`,
          });
        } else {
          m.preset = presetName;
        }
      }
      // D206: `mat shadowonly` (bareword) atau `shadowonly=true`.
      if (args.a === "shadowonly" || args.shadowonly === true) m.shadowOnly = true;
      for (const [k, v] of Object.entries(args)) {
        if (k === "color" || k === "emissive") {
          if (typeof v !== "string") {
            issues.push({ line: lineNo, message: `mat "${k}" must be a #rrggbb color` });
            continue;
          }
          (m as Record<string, unknown>)[k] = v;
        } else if (k === "metal" || k === "rough" || k === "alpha") {
          if (typeof v !== "number") {
            issues.push({ line: lineNo, message: `mat "${k}" must be a number` });
            continue;
          }
          (m as Record<string, unknown>)[k] = v;
        } else if (k === "a" && typeof v === "string") {
          // D217: bareword preset — sudah divalidasi/dilaporkan blok preset di atas
        } else if ((k === "a" && v === "shadowonly") || k === "shadowonly") {
          m.shadowOnly = true;
        } else if (k === "preset") {
          // sudah divalidasi di blok preset di atas
        } else if (k === "name") {
          if (typeof v !== "string") {
            issues.push({ line: lineNo, message: `mat "name" must be a quoted string` });
            continue;
          }
          m.name = v;
        } else {
          issues.push({
            line: lineNo,
            message: `unknown mat option "${k}" (available: color, metal, rough, emissive, alpha, name, shadowonly, preset)`,
          });
        }
      }
      current.mat = m;
      return;
    }
    if (kw === "pivot") {
      if (!current) {
        issues.push({ line: lineNo, message: `"pivot" appears before any "part" statement` });
        return;
      }
      const pb = parseBareArgs(st, lineNo);
      if (pb.error) {
        issues.push({ line: lineNo, message: `pivot: ${pb.error}` });
        return;
      }
      const args = pb.args ?? {};
      const x = numArg(args, "x", 0, 0);
      const y = numArg(args, "y", 1, 0);
      const z = numArg(args, "z", 2, 0);
      if (typeof x === "object") {
        issues.push({ line: lineNo, message: `pivot x: ${x.error}` });
        return;
      }
      if (typeof y === "object") {
        issues.push({ line: lineNo, message: `pivot y: ${y.error}` });
        return;
      }
      if (typeof z === "object") {
        issues.push({ line: lineNo, message: `pivot z: ${z.error}` });
        return;
      }
      current.pivot = [x, y, z];
      return;
    }
    if (kw === "parent") {
      if (!current) {
        issues.push({ line: lineNo, message: `"parent" appears before any "part" statement` });
        return;
      }
      const p = next(st);
      if (p?.type === "ident" && p.value === "none") {
        current.parent = undefined;
        return;
      }
      if (p?.type !== "ident") {
        issues.push({ line: lineNo, message: `parent expects a part name or "none"` });
        return;
      }
      current.parent = p.value;
      return;
    }
    if (kw === "bevel") {
      // D197: `bevel 0.05` (atau bevel w=0.05) — statement blok part,
      // SETELAH boolean part selesai (design review TIER 2 item 3:
      // chamfer terbatas box/cyl axis-aligned; profil bulat ditunda).
      if (!current) {
        issues.push({ line: lineNo, message: `"bevel" appears before any "part" statement` });
        return;
      }
      if (current.bevel !== undefined) {
        issues.push({ line: lineNo, message: `part "${current.name}" already has a bevel; only one bevel per part is allowed` });
        return;
      }
      const pb = parseBareArgs(st, lineNo);
      if (pb.error) {
        issues.push({ line: lineNo, message: `bevel: ${pb.error}` });
        return;
      }
      const args = pb.args ?? {};
      const w = numArg(args, "w", 0, 0);
      if (typeof w === "object") {
        issues.push({ line: lineNo, message: `bevel: ${w.error}` });
        return;
      }
      if (w <= 0) {
        issues.push({ line: lineNo, message: "bevel needs a positive width, e.g. bevel 0.02" });
        return;
      }
      current.bevel = { w, line: lineNo };
      return;
    }
    if (kw === "tex") {
      // D222: `tex <pattern> scale=4 color2=#hex` — slot tekstur
      // prosedural per part (albedo = lerp(base, color2, m));
      // pattern periodik tile seamless (lihat textures.ts).
      if (!current) {
        issues.push({ line: lineNo, message: `"tex" appears before any "part" statement` });
        return;
      }
      if (current.tex) {
        issues.push({ line: lineNo, message: `part "${current.name}" already has a tex; only one tex per part is allowed` });
        return;
      }
      const patTok = next(st);
      const pat = patTok?.type === "ident" ? patTok.value : "";
      if (!(TEX_PATTERNS as readonly string[]).includes(pat)) {
        issues.push({ line: lineNo, message: `unknown tex pattern "${pat}" (available: ${TEX_PATTERNS.join(", ")})` });
        return;
      }
      const tb = parseBareArgs(st, lineNo);
      if (tb.error) {
        issues.push({ line: lineNo, message: `tex: ${tb.error}` });
        return;
      }
      const tArgs = tb.args ?? {};
      let scale = 4;
      if (tArgs.scale !== undefined) {
        if (typeof tArgs.scale !== "number") {
          issues.push({ line: lineNo, message: "tex scale must be a number, e.g. tex checker scale=4" });
          return;
        }
        scale = tArgs.scale;
      }
      if (scale < 0.25 || scale > 64) {
        issues.push({ line: lineNo, message: `tex scale must be 0.25..64 (got ${scale})` });
        return;
      }
      let color2: string | undefined;
      if (tArgs.color2 !== undefined) {
        if (typeof tArgs.color2 !== "string") {
          issues.push({ line: lineNo, message: "tex color2 must be a #rrggbb color" });
          return;
        }
        color2 = tArgs.color2;
      }
      current.tex = { pattern: pat as TexPattern, scale, color2, line: lineNo };
      return;
    }
    if (kw === "uv") {
      // D221: `uv planar` (default) atau `uv box` — mode proyeksi
      // TEXCOORD_0 per part. "box" = triplanar lembut: kunci dominan
      // per vertex dari normal face — tanpa pemisahan vertex (mesh
      // kanonik tetap utuh; seam keras hanya di atlas bake).
      if (!current) {
        issues.push({ line: lineNo, message: `"uv" appears before any "part" statement` });
        return;
      }
      const modeTok = next(st);
      const mode = modeTok?.type === "ident" ? modeTok.value : "";
      if (mode !== "planar" && mode !== "box") {
        issues.push({ line: lineNo, message: 'uv mode must be "planar" or "box", e.g. uv box' });
        return;
      }
      current.uvMode = mode;
      return;
    }
        if (kw === "blend") {
      // D218: `blend 0.05` (atau blend r=0.05) — smin-style organic melt:
      // SETELAH boolean, vertex dekat bidang sambungan dihaluskan
      // (Laplacian berbobot falloff, clay). Butuh ekspresi 2+ term.
      if (!current) {
        issues.push({ line: lineNo, message: `"blend" appears before any "part" statement` });
        return;
      }
      if (current.blend !== undefined) {
        issues.push({ line: lineNo, message: `part "${current.name}" already has a blend; only one blend per part is allowed` });
        return;
      }
      const pb2 = parseBareArgs(st, lineNo);
      if (pb2.error) {
        issues.push({ line: lineNo, message: `blend: ${pb2.error}` });
        return;
      }
      const args2 = pb2.args ?? {};
      const r2v = numArg(args2, "r", 0, 0);
      if (typeof r2v === "object") {
        issues.push({ line: lineNo, message: `blend: ${r2v.error}` });
        return;
      }
      if (r2v <= 0) {
        issues.push({ line: lineNo, message: "blend needs a positive radius, e.g. blend 0.03" });
        return;
      }
      current.blend = { r: r2v, line: lineNo };
      return;
    }
    if (kw === "joint") {
      // D196: joint <id> parent=<part> child=<part> [axis=x|y|z]
      // [min=<deg>] [max=<deg>] [x=.. y=.. z=..] — metadata rig.
      const idTok = next(st);
      if (idTok?.type !== "ident") {
        issues.push({ line: lineNo, message: "joint expects an id, e.g. joint neck parent=body child=head" });
        return;
      }
      const pb = parseBareArgs(st, lineNo);
      if (pb.error) {
        issues.push({ line: lineNo, message: `joint: ${pb.error}` });
        return;
      }
      const args = pb.args ?? {};
      const strA = (key: string): string | { error: string } => {
        const v = args[key];
        if (v === undefined || v === null) return "";
        if (typeof v !== "string") return { error: `"${key}" must be a part name` };
        return v;
      };
      const parent = strA("parent");
      const child = strA("child");
      const axis = strA("axis");
      const minV = numArg(args, "min", -1, 0);
      const maxV = numArg(args, "max", -1, 0);
      const jx = numArg(args, "x", -1, 0);
      const jy = numArg(args, "y", -1, 0);
      const jz = numArg(args, "z", -1, 0);
      const badStr = [parent, child, axis].find((r) => typeof r === "object") as { error: string } | undefined;
      const badNum = [minV, maxV, jx, jy, jz].find((r) => typeof r === "object") as
        | { error: string }
        | undefined;
      const bad = badStr ?? badNum;
      if (bad) {
        issues.push({ line: lineNo, message: `joint: ${bad.error}` });
        return;
      }
      const parentName = parent as string;
      const childName = child as string;
      const axisName = axis as string;
      const jmin = minV as number;
      const jmax = maxV as number;
      if (axisName !== "" && axisName !== "x" && axisName !== "y" && axisName !== "z") {
        issues.push({ line: lineNo, message: `joint axis must be x, y, or z (got "${axisName}")` });
        return;
      }
      joints.push({
        id: idTok.value,
        parent: parentName,
        child: childName,
        axis: axisName === "" ? "y" : (axisName as "x" | "y" | "z"),
        limitsDeg: [jmin, jmax],
        pivot: [jx as number, jy as number, jz as number],
        line: lineNo,
      });
      return;
    }
    if (kw === "pose") {
      // D200: pose <joint>=<deg> [<joint>=<deg> ...] — pose statis (variant).
      // Assignment per joint; statement boleh muncul berkali (last-wins).
      const assign: { joint: string; deg: number }[] = [];
      for (;;) {
        const idTok = peek(st);
        if (idTok?.type !== "ident") break;
        const eq = st.toks[st.pos + 1];
        if (!(eq?.type === "punct" && eq.value === "=")) {
          issues.push({ line: lineNo, message: "pose expects joint=value pairs, e.g. pose neck=35 armL=-20" });
          return;
        }
        next(st);
        next(st);
        const numTok = next(st);
        if (numTok?.type !== "number") {
          issues.push({ line: lineNo, message: "pose: \"" + idTok.value + "\" expects a number of degrees" });
          return;
        }
        const n = Number(numTok.value);
        if (!Number.isFinite(n)) {
          issues.push({ line: lineNo, message: "pose: invalid number \"" + numTok.value + "\"" });
          return;
        }
        assign.push({ joint: idTok.value, deg: n });
      }
      if (assign.length === 0) {
        issues.push({ line: lineNo, message: "pose expects joint=value pairs, e.g. pose neck=35 armL=-20" });
        return;
      }
      for (const a of assign) poses.push({ joint: a.joint, angleDeg: a.deg, line: lineNo });
      return;
    }
    if ((RESERVED_KEYWORDS as readonly string[]).includes(kw)) {
      issues.push({ line: lineNo, message: `"${kw}" is planned for a future version and not yet available` });
      return;
    }
    issues.push({
      line: lineNo,
      message: `unknown statement "${kw}" (expected part / scene / render / light / mat / pivot / parent)`,
    });
  });

  // semantic validation
  const names = new Set<string>();
  for (const p of parts) {
    if (names.has(p.name)) {
      issues.push({ line: p.line, message: `duplicate part name "${p.name}"` });
    }
    names.add(p.name);
  }
  const seen = new Set<string>();
  for (const p of parts) {
    seen.add(p.name);
    const refs: string[] = [];
    for (const term of [p.expr?.first, ...(p.expr?.rest.map((r) => r.term) ?? [])]) {
      if (!term) continue;
      if (term.head.kind === "ref") refs.push(term.head.name);
      for (const op of term.ops) {
        if (op.op === "on") {
          const ref = op.args.ref ?? op.args.a;
          if (typeof ref === "string") refs.push(ref);
        }
      }
    }
    for (const ref of refs) {
      if (!names.has(ref)) {
        issues.push({ line: p.line, message: `part "${ref}" is not defined anywhere in this file` });
      } else if (!seen.has(ref)) {
        issues.push({ line: p.line, message: `part "${ref}" is used before it is defined — parts evaluate top to bottom` });
      }
    }
    if (p.parent && !names.has(p.parent)) {
      issues.push({ line: p.line, message: `parent part "${p.parent}" is not defined in this file` });
    }
    if (p.parent === p.name) {
      issues.push({ line: p.line, message: `part "${p.name}" cannot be its own parent` });
    }
  }
  // parent chain: tak boleh siklus (a→b→a) — glTF node graph harus DAG.
  const parentOf = new Map<string, string | undefined>();
  for (const p of parts) parentOf.set(p.name, p.parent);
  for (const p of parts) {
    const chain = new Set<string>();
    let cur: string | undefined = p.name;
    while (cur !== undefined) {
      if (chain.has(cur)) {
        issues.push({
          line: p.line,
          message: `part hierarchy has a cycle through "${cur}" — parents must form a tree`,
        });
        break;
      }
      chain.add(cur);
      cur = parentOf.get(cur);
    }
  }
  // D196: validasi semantik joint — referensi part, duplikat id,
  // self-loop, urutan limits, dan konflik parent statement (part yang
  // jadi child joint TIDAK boleh punya parent sendiri: hierarki
  // export menggantungnya di bawah node joint).
  // D219: validasi semantik track anim — part ada, >= 2 key, ease konsisten.
  for (const a of anims) {
    if (!names.has(a.part)) {
      issues.push({ line: a.line, message: `anim "${a.name}": part "${a.part}" is not defined in this file` });
    }
    if (a.keys.length < 2) {
      issues.push({ line: a.line, message: `anim "${a.name}": needs at least 2 key frames (got ${a.keys.length})` });
    }
    const eases = new Set(a.keys.map((k) => k.ease));
    if (eases.size > 1) {
      issues.push({ line: a.line, message: `anim "${a.name}": all keys must use the same ease (linear, step, in, out or inout)` });
    }
  }
  const jointIds = new Set<string>();
  const jointChild = new Map<string, string>();
  for (const j of joints) {
    if (jointIds.has(j.id)) {
      issues.push({ line: j.line, message: `duplicate joint id "${j.id}"` });
    }
    jointIds.add(j.id);
    if (!names.has(j.parent)) {
      issues.push({ line: j.line, message: `joint "${j.id}": parent part "${j.parent}" is not defined in this file` });
    }
    if (!names.has(j.child)) {
      issues.push({ line: j.line, message: `joint "${j.id}": child part "${j.child}" is not defined in this file` });
    }
    if (j.parent === j.child) {
      issues.push({ line: j.line, message: `joint "${j.id}" cannot connect a part to itself` });
    }
    if (j.limitsDeg[0] > j.limitsDeg[1]) {
      issues.push({ line: j.line, message: `joint "${j.id}": min (${j.limitsDeg[0]}) must be <= max (${j.limitsDeg[1]})` });
    }
    if (jointChild.has(j.child)) {
      issues.push({
        line: j.line,
        message: `part "${j.child}" is the child of more than one joint ("${jointChild.get(j.child)}" and "${j.id}")`,
      });
    }
    jointChild.set(j.child, j.id);
  }
  // D200: validasi semantik pose — joint harus terdefinisi. Duplikat
  // assignment antar statement = last-wins (bukan error; workflow variant
  // menyalin file lalu mengedit nilai di baris pose yang sama).
  for (const ps of poses) {
    if (!jointIds.has(ps.joint)) {
      issues.push({ line: ps.line, message: "pose: joint \"" + ps.joint + "\" is not defined in this file" });
    }
  }
  for (const p of parts) {
    const jid = jointChild.get(p.name);
    if (jid !== undefined && p.parent !== undefined) {
      issues.push({
        line: p.line,
        message: `part "${p.name}" declares parent "${p.parent}" but is the child of joint "${jid}" — a jointed child hangs under its joint, remove the parent line`,
      });
    }
  }
  if (parts.length === 0) {
    issues.push({ line: 1, message: "no parts defined — add at least one, e.g. part body = box(1, 1, 1)" });
  }

  if (issues.length > 0 || !parts.every((p) => p.expr)) return { issues };
  return {
    doc: {
      format: "yui-sculpt",
      version: 1,
      title,
      render,
      lights,
      parts: parts.map((p) => ({
        name: p.name,
        expr: p.expr as ExprNode,
        mat: p.mat,
        pivot: p.pivot,
        parent: p.parent,
        bevel: p.bevel,
        blend: p.blend,
        uvMode: p.uvMode,
        tex: p.tex,
        line: p.line,
      })),
      joints,
      poses,
      anims,
    },
    issues,
  };
}
