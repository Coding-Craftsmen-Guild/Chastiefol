import { describe, it, expect } from "vitest";
import { buildStructureTree } from "./structure.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const fileUid = uid("frontend", "File", "src/OrderList.tsx", "src/OrderList.tsx");
const compUid = uid("frontend", "Component", "src/OrderList.tsx", "OrderList");

const frags: RawGraphFragment[] = [
  {
    file: "src/OrderList.tsx",
    nodes: [
      { uid: fileUid, kind: "File", layer: "frontend", name: "src/OrderList.tsx", path: "src/OrderList.tsx" },
      { uid: compUid, kind: "Component", layer: "frontend", name: "OrderList", path: "src/OrderList.tsx" },
    ],
    edges: [], unresolved: [],
  },
];

describe("buildStructureTree", () => {
  const { nodes, edges } = buildStructureTree("/repo", frags, ["typescript"]);
  it("creates a single Project node", () => {
    expect(nodes.filter((n) => n.kind === "Project").length).toBe(1);
  });
  it("always creates a root Folder node for the project directory", () => {
    expect(nodes.some((n) => n.kind === "Folder")).toBe(true);
  });
  it("creates a Folder node for src/", () => {
    expect(nodes.some((n) => n.kind === "Folder" && n.name === "src")).toBe(true);
  });
  it("emits CONTAINS chain: Project->rootFolder, rootFolder->src, src->File, File->symbol", () => {
    const proj = nodes.find((n) => n.kind === "Project")!;
    const rootFolder = nodes.find((n) => n.kind === "Folder" && n.name === "repo")!;
    const srcFolder = nodes.find((n) => n.kind === "Folder" && n.name === "src")!;
    expect(edges.some((e) => e.type === "CONTAINS" && e.fromUid === proj.uid && e.toUid === rootFolder.uid)).toBe(true);
    expect(edges.some((e) => e.type === "CONTAINS" && e.fromUid === rootFolder.uid && e.toUid === srcFolder.uid)).toBe(true);
    expect(edges.some((e) => e.type === "CONTAINS" && e.fromUid === srcFolder.uid && e.toUid === fileUid)).toBe(true);
    expect(edges.some((e) => e.type === "CONTAINS" && e.fromUid === fileUid && e.toUid === compUid)).toBe(true);
  });
});
