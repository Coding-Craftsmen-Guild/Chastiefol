import { describe, it, expect } from "vitest";
import { resolveRenders } from "./renders.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const listComp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const rowComp = uid("frontend", "Component", "OrderRow.tsx", "OrderRow");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: listComp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [
      { type: "IMPORTS", fromUid: uid("frontend","File","OrderList.tsx","OrderList.tsx"), target: "./OrderRow" },
      { type: "RENDERS", fromUid: listComp, target: "OrderRow", props: {} },
    ],
  },
  {
    file: "OrderRow.tsx",
    nodes: [{ uid: rowComp, kind: "Component", layer: "frontend", name: "OrderRow", path: "OrderRow.tsx" }],
    edges: [], unresolved: [],
  },
];

describe("resolveRenders", () => {
  const table = buildSymbolTable(frags);
  const edges = resolveRenders(frags, table);
  it("resolves RENDERS to a component with a matching name", () => {
    expect(edges.some((e) => e.type === "RENDERS" && e.fromUid === listComp && e.toUid === rowComp)).toBe(true);
  });
});
