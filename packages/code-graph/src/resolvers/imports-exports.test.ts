import { describe, it, expect } from "vitest";
import { resolveImportsExports } from "./imports-exports.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const listFile = uid("frontend", "File", "OrderList.tsx", "OrderList.tsx");
const rowFile = uid("frontend", "File", "OrderRow.tsx", "OrderRow.tsx");
const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [
      { uid: listFile, kind: "File", layer: "frontend", name: "OrderList.tsx", path: "OrderList.tsx" },
      { uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" },
    ],
    edges: [],
    unresolved: [
      { type: "IMPORTS", fromUid: listFile, target: "react" },
      { type: "IMPORTS", fromUid: listFile, target: "./OrderRow" },
      { type: "EXPORTS", fromUid: listFile, target: "OrderList" },
    ],
  },
  {
    file: "OrderRow.tsx",
    nodes: [{ uid: rowFile, kind: "File", layer: "frontend", name: "OrderRow.tsx", path: "OrderRow.tsx" }],
    edges: [], unresolved: [],
  },
];

describe("resolveImportsExports", () => {
  const table = buildSymbolTable(frags);
  const { nodes, edges } = resolveImportsExports(frags, table);

  it("mints an ExternalDependency node for a bare specifier (react)", () => {
    expect(nodes.find((n) => n.kind === "ExternalDependency" && n.name === "react")).toBeTruthy();
  });
  it("resolves IMPORTS of a bare specifier to the ExternalDependency", () => {
    const ext = nodes.find((n) => n.kind === "ExternalDependency" && n.name === "react")!;
    expect(edges.some((e) => e.type === "IMPORTS" && e.fromUid === listFile && e.toUid === ext.uid)).toBe(true);
  });
  it("resolves a relative IMPORTS to the target repo File", () => {
    expect(edges.some((e) => e.type === "IMPORTS" && e.fromUid === listFile && e.toUid === rowFile)).toBe(true);
  });
  it("mints a Module node for a file with exports and emits EXPORTS edge to the symbol", () => {
    expect(nodes.find((n) => n.kind === "Module" && n.path === "OrderList.tsx")).toBeTruthy();
    expect(edges.some((e) => e.type === "EXPORTS" && e.toUid === comp)).toBe(true);
  });
  it("dedupes ExternalDependency nodes by name", () => {
    expect(nodes.filter((n) => n.kind === "ExternalDependency" && n.name === "react").length).toBe(1);
  });
});
