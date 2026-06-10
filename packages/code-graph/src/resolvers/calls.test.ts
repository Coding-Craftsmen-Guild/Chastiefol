import { describe, it, expect } from "vitest";
import { resolveCalls } from "./calls.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const listFile = uid("frontend", "File", "OrderList.tsx", "OrderList.tsx");
const listComp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const helperFn = uid("frontend", "Function", "util.ts", "helper");
const sameFile = uid("frontend", "File", "a.ts", "a.ts");
const innerFn = uid("frontend", "Function", "a.ts", "inner");
const outerFn = uid("frontend", "Function", "a.ts", "outer");
const fileB = uid("frontend", "Function", "b.ts", "handle");
const fileCcaller = uid("frontend", "Function", "c.ts", "caller");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [
      { uid: listFile, kind: "File", layer: "frontend", name: "OrderList.tsx", path: "OrderList.tsx" },
      { uid: listComp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" },
    ],
    edges: [],
    unresolved: [{ type: "CALLS", fromUid: listComp, target: "helper", props: { imported: true, fromModule: "./util" } }],
  },
  {
    file: "util.ts",
    nodes: [{ uid: helperFn, kind: "Function", layer: "frontend", name: "helper", path: "util.ts" }],
    edges: [], unresolved: [{ type: "EXPORTS", fromUid: uid("frontend","File","util.ts","util.ts"), target: "helper" }],
  },
  {
    file: "a.ts",
    nodes: [
      { uid: sameFile, kind: "File", layer: "frontend", name: "a.ts", path: "a.ts" },
      { uid: outerFn, kind: "Function", layer: "frontend", name: "outer", path: "a.ts" },
      { uid: innerFn, kind: "Function", layer: "frontend", name: "inner", path: "a.ts" },
    ],
    edges: [],
    unresolved: [{ type: "CALLS", fromUid: outerFn, target: "inner", props: { imported: false } }],
  },
  {
    file: "b.ts",
    nodes: [{ uid: fileB, kind: "Function", layer: "frontend", name: "handle", path: "b.ts" }],
    edges: [], unresolved: [],
  },
  {
    file: "c.ts",
    nodes: [{ uid: fileCcaller, kind: "Function", layer: "frontend", name: "caller", path: "c.ts" }],
    edges: [],
    unresolved: [{ type: "CALLS", fromUid: fileCcaller, target: "handle", props: { imported: false } }],
  },
];

describe("resolveCalls", () => {
  const table = buildSymbolTable(frags);
  const { edges, skipped } = resolveCalls(frags, table);

  it("resolves an imported call to the exporting file's symbol", () => {
    expect(edges.some((e) => e.type === "CALLS" && e.fromUid === listComp && e.toUid === helperFn)).toBe(true);
  });
  it("resolves a same-file call", () => {
    expect(edges.some((e) => e.type === "CALLS" && e.fromUid === outerFn && e.toUid === innerFn)).toBe(true);
  });
  it("DROPS an ambiguous cross-file call with no import (precision)", () => {
    expect(edges.some((e) => e.type === "CALLS" && e.fromUid === fileCcaller)).toBe(false);
  });
  it("counts skipped/ambiguous calls", () => {
    expect(skipped).toBeGreaterThanOrEqual(1);
  });
});
