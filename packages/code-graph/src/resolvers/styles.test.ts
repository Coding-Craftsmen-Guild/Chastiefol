import { describe, it, expect } from "vitest";
import { resolveStyles } from "./styles.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const style = uid("frontend", "StyleFile", "orders.css", "orders.css");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [
      { type: "STYLES_WITH", fromUid: comp, target: "orders" },
      { type: "STYLES_WITH", fromUid: comp, target: "nonexistent" },
    ],
  },
  {
    file: "orders.css",
    nodes: [{ uid: style, kind: "StyleFile", layer: "frontend", name: "orders.css", path: "orders.css",
             props: { classes: ["orders", "row"] } }],
    edges: [], unresolved: [],
  },
];

describe("resolveStyles", () => {
  const table = buildSymbolTable(frags);
  const edges = resolveStyles(frags, table);
  it("resolves STYLES_WITH class to the StyleFile defining it", () => {
    expect(edges.some((e) => e.type === "STYLES_WITH" && e.fromUid === comp && e.toUid === style)).toBe(true);
  });
  it("drops a class no StyleFile defines", () => {
    expect(edges.filter((e) => e.type === "STYLES_WITH").length).toBe(1);
  });
});
