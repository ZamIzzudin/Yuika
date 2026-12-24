// D242: print/PDF — dialog print browser (destination "Save as PDF")
// membawa dokumen sebagai GAMBAR 2x (jalur render yang sama dengan
// export PNG → invariant preview = print = export tetap utuh).
// SVG vektor sengaja DITUNDA: butuh renderer kedua (divergensi risiko
// invariant); print-to-PDF + PNG + CSV (data) menutup kebutuhan nyata.
import type { DiagramDoc } from "@yuika/core/diagram";
import { renderDiagramCanvas } from "./render";

/** Buka dialog print dengan dokumen di-fit satu halaman landscape.
 *  iframe di-sembunyikan (1px) + dihapus setelah print; atribut
 *  data-printed ditandai setelah print() dipanggil (state jujur utk
 *  pengujian — dialog sendiri milik OS/browser). */
export async function printDiagram(doc: DiagramDoc, title: string): Promise<void> {
  const cv = await renderDiagramCanvas(doc, 2);
  const url = cv.toDataURL("image/png"); // melempar bila canvas tainted (CORS)
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-label", "Diagram print preview");
  iframe.style.cssText =
    "position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;visibility:hidden;";
  await new Promise<void>((resolve) => {
    iframe.onload = () => resolve();
    iframe.srcdoc = [
      "<!doctype html><html><head><meta charset='utf-8'>",
      "<style>",
      "  @page { size: landscape; margin: 12mm; }",
      "  body { margin: 0; display: flex; flex-direction: column; align-items: center; font-family: system-ui, sans-serif; }",
      "  h1 { font-size: 14pt; margin: 0 0 6mm; color: #111; }",
      "  img { max-width: 100%; max-height: 78vh; object-fit: contain; }",
      "  footer { margin-top: 4mm; font-size: 8pt; color: #777; }",
      "</style></head><body>",
      `<h1>${escapeHtml(title)}</h1>`,
      `<img src="${url}" alt="Diagram">`,
      "<footer>Yuika Studio - diagram export</footer>",
      "</body></html>",
    ].join("");
    document.body.appendChild(iframe);
  });
  iframe.contentWindow?.print();
  iframe.dataset.printed = "1";
  setTimeout(() => iframe.remove(), 8000);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
  );
}
