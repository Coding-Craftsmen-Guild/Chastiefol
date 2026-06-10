import { describe, it, expect } from "vitest";
import { buildSymbolTable } from "./symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const compUid = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const rowUid = uid("frontend", "Component", "OrderRow.tsx", "OrderRow");
const fnUid = uid("frontend", "Function", "util.ts", "helper");
const styleUid = uid("frontend", "StyleFile", "orders.css", "orders.css");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: compUid, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [{ type: "EXPORTS", fromUid: uid("frontend","File","OrderList.tsx","OrderList.tsx"), target: "OrderList" }],
  },
  {
    file: "OrderRow.tsx",
    nodes: [{ uid: rowUid, kind: "Component", layer: "frontend", name: "OrderRow", path: "OrderRow.tsx" }],
    edges: [], unresolved: [],
  },
  {
    file: "util.ts",
    nodes: [{ uid: fnUid, kind: "Function", layer: "frontend", name: "helper", path: "util.ts" }],
    edges: [], unresolved: [],
  },
  {
    file: "orders.css",
    nodes: [{ uid: styleUid, kind: "StyleFile", layer: "frontend", name: "orders.css", path: "orders.css",
             props: { classes: ["orders", "row"] } }],
    edges: [], unresolved: [],
  },
];

describe("SymbolTable", () => {
  const t = buildSymbolTable(frags);
  it("byName finds nodes by name", () => {
    expect(t.byName("OrderRow").map((n) => n.uid)).toContain(rowUid);
  });
  it("byFileAndName resolves a symbol in a specific file", () => {
    expect(t.byFileAndName("util.ts", "helper")?.uid).toBe(fnUid);
    expect(t.byFileAndName("util.ts", "missing")).toBeUndefined();
  });
  it("componentsByName filters to components", () => {
    expect(t.componentsByName("OrderRow").map((n) => n.uid)).toEqual([rowUid]);
    expect(t.componentsByName("helper")).toEqual([]);
  });
  it("functionsByName filters to functions", () => {
    expect(t.functionsByName("helper").map((n) => n.uid)).toEqual([fnUid]);
  });
  it("styleClassOwners finds StyleFiles defining a class", () => {
    expect(t.styleClassOwners("orders").map((n) => n.uid)).toContain(styleUid);
    expect(t.styleClassOwners("missing")).toEqual([]);
  });
  it("exportedFrom lists a file's exported symbol names", () => {
    expect(t.exportedFrom("OrderList.tsx")).toContain("OrderList");
  });
});
