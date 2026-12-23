// D230: progressive delivery — deteksi perubahan konten artefak studio
// (.sculpt / .diagram.json) dari poll file tree. Tab gating sudah ada
// (file MUNCUL → rev++), tapi re-write path sama mid-turn (persona bekerja
// bertahap) tidak terdeteksi → viewer tidak reload. Helper ini membuat
// signature per-kind (relPath → size) supaya perubahan ukuran file yang
// sama menaikkan rev → tab Sculpt/Diagram reload isinya.
import type { FileNode } from "@yuika/contracts";

/** Kumpulkan map relPath → signature (mtime bila ada, fallback size).
 *  mtime (D230) menangkap re-write dengan ukuran byte identik. */
export function collectArtifactSizes(
  tree: FileNode[] | undefined,
  suffix: string,
): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (nodes: FileNode[] | undefined): void => {
    for (const n of nodes ?? []) {
      if (n.dir) walk(n.children);
      else if (n.relPath.toLowerCase().endsWith(suffix))
        out.set(n.relPath, n.mtime ?? n.size);
    }
  };
  walk(tree);
  return out;
}

/** true bila ada file baru/hilang ATAU size file yang sama berubah. */
export function artifactSizesChanged(
  prev: Map<string, number>,
  next: Map<string, number>,
): boolean {
  if (prev.size !== next.size) return true;
  for (const [p, size] of next) {
    if (prev.get(p) !== size) return true;
  }
  return false;
}
