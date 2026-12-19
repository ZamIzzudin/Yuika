// Persona runtime (P2-QUA-1 split dari runtime.ts): F1 info/growth/shape/
// rename + F2 Forge (persona custom, share file, backup host). Semua
// fungsi murni atas fs + store; tanpa state hidup.
import { registry } from "../registry.js";
import { listPersonas } from "../personas/loader.js";
import { buildPersonaGrowth } from "../personas/growth.js";
import { loadPersonaShapes, savePersonaShape } from "../personas/shapes.js";
import { loadPersonaRenames, savePersonaRename, clearPersonaRename as clearPersonaRenameWs } from "../personas/rename.js";
import {
  createCustomPersona as createCustomPersonaWs,
  updateCustomPersona as updateCustomPersonaWs,
  deleteCustomPersona as deleteCustomPersonaWs,
  exportPersona as exportPersonaWs,
  importPersona as importPersonaWs,
} from "../personas/custom.js";
import {
  CUSTOM_ALLOWED_TOOLS,
  CustomPersonaResult,
  PersonaShareFile,
  type CreateCustomPersonaRequest,
  type ForgeKit,
  type PersonaGrowth,
  type PersonaInfo,
  type PersonaRename,
  type PersonaRenamesResponse,
  type PersonaShapeOverride,
  type UpdateCustomPersonaRequest,
} from "@yuika/contracts";
import { listSkills } from "../skills/loader.js";
import { buildBackupBundle, restoreScriptText, type BackupBundle } from "../backup/bundle.js";
import { resolveRepoRoot, type YuiPaths } from "../paths.js";
import type { ISessionStore } from "../session/store.js";
import type { ProjectStore } from "../project/store.js";

/** API persona yang di-spread ke return createYuiRuntime (nama method
 *  = kontrak REST yang sudah ada). */
export function createPersonaRuntime(deps: {
  paths: YuiPaths;
  store: ISessionStore;
  projectStore: ProjectStore;
}) {
  const { paths, store, projectStore } = deps;
function listPersonaInfos(): PersonaInfo[] {
  return listPersonas(paths.personasDir, paths.workspacePath).map((p) => ({
    id: p.manifest.id,
    name: p.manifest.name,
    expertise: p.manifest.expertise,
    description: p.manifest.description,
    portrait: p.manifest.assets.portrait,
    states: p.manifest.assets.expressions,
    custom: p.manifest.custom,
    ...(p.manifest.base ? { base: p.manifest.base } : {}),
  }));
}

 /** growth persona, dikurasi dari sesi/turn/task nyata. */
function personaGrowth(): PersonaGrowth[] {
  return buildPersonaGrowth(
    listPersonas(paths.personasDir, paths.workspacePath).map((p) => ({ id: p.manifest.id, name: p.manifest.name, domain: p.manifest.memory.domain })),
    store,
    projectStore,
  );
}

/** Menu Persona (2026-11): override bentuk geometri maskot, hanya entri
 *  yang dipilih user; tanpa entri = default web (PERSONA_SHAPE). */
function personaShapes(): PersonaShapeOverride[] {
  const map = loadPersonaShapes(paths.workspacePath);
  return Object.entries(map)
    .filter(([, shape]) => shape)
    .map(([personaId, shape]) => ({ personaId, shape: shape as PersonaShapeOverride["shape"] }))
    .sort((a, b) => a.personaId.localeCompare(b.personaId));
}

function setPersonaShape(personaId: string, shape: string): PersonaShapeOverride {
  return savePersonaShape(
    paths.workspacePath,
    personaId,
    shape,
    listPersonas(paths.personasDir, paths.workspacePath).map((p) => p.manifest.id),
  );
}

/** F1 rename: daftar override nama tampilan (id internal tidak berubah). */
function personaRenames(): PersonaRenamesResponse["renames"] {
  const defaults = new Map(
    listPersonas(paths.personasDir).map((p) => [p.manifest.id, { name: p.manifest.name, description: p.manifest.description }]),
  );
  return Object.values(loadPersonaRenames(paths.workspacePath))
    .filter((r) => defaults.has(r.personaId))
    .map((r) => ({
      personaId: r.personaId,
      name: r.name,
      description: r.description,
      defaultName: defaults.get(r.personaId)!.name,
    }))
    .sort((a, b) => a.personaId.localeCompare(b.personaId));
}

function setPersonaRename(personaId: string, name: string, description?: string | null): PersonaRename {
  return savePersonaRename(
    paths.workspacePath,
    personaId,
    { name, description: description ?? null },
    listPersonas(paths.personasDir).map((p) => p.manifest.id),
  );
}

function clearPersonaRename(personaId: string): boolean {
  return clearPersonaRenameWs(paths.workspacePath, personaId);
}

// ---- F2 Persona Forge: persona custom mandiri (workspace/personas/) ----
function forgePaths() {
  return { personasDir: paths.personasDir, skillsDir: paths.skillsDir, workspacePath: paths.workspacePath };
}

function createCustomPersona(input: CreateCustomPersonaRequest): CustomPersonaResult {
  const p = createCustomPersonaWs(forgePaths(), input);
  // Shape dipilih saat forge → tulis bersamaan (override eksplisit).
  if (input.shape) {
    savePersonaShape(paths.workspacePath, p.manifest.id, input.shape, [p.manifest.id]);
  }
  return CustomPersonaResult.parse({
    id: p.manifest.id,
    name: p.manifest.name,
    description: p.manifest.description,
    ...(p.manifest.base ? { base: p.manifest.base } : {}),
    custom: true,
    tools: p.manifest.tools,
  });
}

function updateCustomPersona(id: string, input: UpdateCustomPersonaRequest): CustomPersonaResult {
  const p = updateCustomPersonaWs(forgePaths(), id, input);
  return CustomPersonaResult.parse({
    id: p.manifest.id,
    name: p.manifest.name,
    description: p.manifest.description,
    ...(p.manifest.base ? { base: p.manifest.base } : {}),
    custom: true,
    tools: p.manifest.tools,
  });
}

/** F2 backup: arsip seluruh data host (workspace + db) satu bundle JSON. */
async function backupBundle(): Promise<BackupBundle> {
  return await buildBackupBundle({
    workspacePath: paths.workspacePath,
    dbPath: paths.dbPath,
    repoRoot: resolveRepoRoot(),
  });
}

/** F2 backup: script restore .mjs self-contained (data ter-embed) - file
 *  yang bisa dijalankan user di host mana pun untuk memulihkan data. */
async function backupRestoreScript(): Promise<string> {
  return restoreScriptText(await backupBundle());
}

/** F2 share: export persona custom jadi file JSON (dibagikan antar-install). */
function exportPersona(id: string): PersonaShareFile {
  return exportPersonaWs(forgePaths(), id);
}

/** F2 share: import file share -> persona custom baru (validasi penuh). */
function importPersona(file: PersonaShareFile): CustomPersonaResult {
  const parsed = PersonaShareFile.parse(file);
  const p = importPersonaWs(forgePaths(), parsed);
  if (parsed.shape) {
    savePersonaShape(paths.workspacePath, p.manifest.id, parsed.shape, [p.manifest.id]);
  }
  return CustomPersonaResult.parse({
    id: p.manifest.id,
    name: p.manifest.name,
    description: p.manifest.description,
    custom: true,
    tools: p.manifest.tools,
  });
}

function deleteCustomPersona(id: string): boolean {
  return deleteCustomPersonaWs(forgePaths(), id);
}

/** F2: bahan baku wizard forge - persona lengkap (prompt + skills) + bank. */
function forgeKit(): ForgeKit {
  return {
    personas: listPersonas(paths.personasDir, paths.workspacePath).map((p) => ({
      id: p.manifest.id,
      name: p.manifest.name,
      description: p.manifest.description,
      personaMd: p.personaMd,
      tools: p.manifest.tools,
      skills: p.manifest.skills.bundled,
      custom: p.manifest.custom,
      ...(p.manifest.base ? { base: p.manifest.base } : {}),
    })),
    skills: listSkills(paths.skillsDir).map((s) => ({ name: s.name, description: s.description })),
    // Deskripsi native functions (tooltip wizard) dari registry live.
    nativeTools: Object.fromEntries(
      registry.toolSchemas([...CUSTOM_ALLOWED_TOOLS]).map((s) => [s.name, s.description]),
    ),
  };
}

  return {
    listPersonas: listPersonaInfos,
    personaGrowth,
    personaShapes,
    setPersonaShape,
    personaRenames,
    setPersonaRename,
    clearPersonaRename,
    createCustomPersona,
    updateCustomPersona,
    deleteCustomPersona,
    exportPersona,
    importPersona,
    backupBundle,
    backupRestoreScript,
    forgeKit,
  };
}
