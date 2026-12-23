// D229: unit test contract attach node diagram (lib/diagram/ref.ts) —
// payload, kap, roundtrip build/parse, label.
import { describe, expect, it } from "vitest";
import type { DiagramDoc } from "@yuika/core/diagram";
import { parseDiagramDoc } from "@yuika/core/diagram";
import {
  buildDiagramAttachmentText,
  diagramRefLabel,
  DIAGRAM_ATTACH_MARKER,
  makeDiagramRefs,
  MAX_DIAGRAM_NODES_PER_REF,
  parseDiagramAttachment,
} from "../ref";

const RAW = JSON.stringify({
  format: "yui-diagram",
  version: 2,
  title: "Funnel report",
  size: { w: 900, h: 600 },
  layout: { algorithm: "grid" },
  nodes: [
    { id: "kpi", type: "metric", value: "+18%", label: "conversion" },
    {
      id: "flow",
      type: "chart",
      title: "Stage funnel",
      chartKind: "funnel",
      series: [{ values: [100, 64, 31, 12] }],
    },
    { id: "note", type: "text", title: "Takeaway", text: "Pricing step is the leak." },
  ],
  edges: [],
});

function doc(): DiagramDoc {
  const p = parseDiagramDoc(RAW);
  if (!p.ok) throw new Error("fixture invalid");
  return p.doc;
}

describe("D229 makeDiagramRefs", () => {
  it("payload: node terpilih (urut dokumen), ringkasan + JSON verbatim", () => {
    const refs = makeDiagramRefs("reports/funnel.diagram.json", doc(), ["note", "flow"]);
    expect(refs).toHaveLength(1);
    const r = refs[0]!;
    expect(r.relPath).toBe("reports/funnel.diagram.json");
    expect(r.fileName).toBe("funnel.diagram.json");
    expect(r.title).toBe("Funnel report");
    expect(r.totalNodes).toBe(3);
    expect(r.nodeIds).toEqual(["flow", "note"]);
    expect(r.nodeSummaries[0]).toContain('chart funnel "Stage funnel"');
    expect(r.nodeSummaries[1]).toContain("note (text");
    expect(JSON.parse(r.nodeSources[0]!)).toMatchObject({ id: "flow", type: "chart", chartKind: "funnel" });
  });

  it("kap: maks node per ref; node tak dikenal diabaikan; kosong → []", () => {
    const many: DiagramDoc["nodes"] = Array.from({ length: 20 }, (_, i) => ({
      id: `n${i}`,
      type: "text",
      text: "x",
    }));
    const d = { ...doc(), nodes: many };
    const refs = makeDiagramRefs("a.diagram.json", d, many.map((n) => n.id));
    expect(refs[0]!.nodeIds).toHaveLength(MAX_DIAGRAM_NODES_PER_REF);
    expect(makeDiagramRefs("a.diagram.json", doc(), ["nope"])).toHaveLength(0);
    expect(makeDiagramRefs("a.diagram.json", doc(), [])).toHaveLength(0);
  });

  it("label chip: nama file + ringkasan dipangkas", () => {
    const refs = makeDiagramRefs("reports/funnel.diagram.json", doc(), ["flow", "note", "kpi"]);
    const l = diagramRefLabel(refs[0]!);
    expect(l).toContain("funnel.diagram.json");
    expect(l).toContain("chart funnel");
    expect(l).toContain("+1");
  });
});

describe("D229 buildDiagramAttachmentText + parseDiagramAttachment", () => {
  it("roundtrip: marker + daftar + fenced json + hint; parse balik chip", () => {
    const refs = makeDiagramRefs("reports/funnel.diagram.json", doc(), ["flow", "note"]);
    const text = buildDiagramAttachmentText(refs);
    expect(text).toContain(DIAGRAM_ATTACH_MARKER);
    expect(text).toContain("- reports/funnel.diagram.json \"Funnel report\" / nodes:");
    expect(text).toContain("```json");
    expect(text).toContain('"chartKind": "funnel"');
    const p = parseDiagramAttachment(`please revise the funnel\n\n${text}`);
    expect(p).not.toBeNull();
    expect(p!.labels).toHaveLength(1);
    expect(p!.labels[0]).toContain("flow");
    expect(p!.source).toContain('"chartKind": "funnel"');
    expect(p!.text).toBe("please revise the funnel");
  });

  it("teks tanpa marker → null; hint dibuang dari teks hasil parse", () => {
    expect(parseDiagramAttachment("plain message")).toBeNull();
    const refs = makeDiagramRefs("a.diagram.json", doc(), ["kpi"]);
    const p = parseDiagramAttachment(`revise this\n\n${buildDiagramAttachmentText(refs)}`);
    expect(p!.text).toBe("revise this");
    expect(p!.text).not.toContain("read_file");
  });
});
