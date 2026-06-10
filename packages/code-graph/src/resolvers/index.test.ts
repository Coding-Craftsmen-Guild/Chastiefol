import { describe, it, expect } from "vitest";
import { resolve } from "./index.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const hook = uid("frontend", "Hook", "useOrders.ts", "useOrders");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [{ type: "USES_HOOK", fromUid: comp, target: "useOrders" }],
  },
  {
    file: "useOrders.ts",
    nodes: [{ uid: hook, kind: "Hook", layer: "frontend", name: "useOrders", path: "useOrders.ts" }],
    edges: [], unresolved: [],
  },
];

describe("resolve orchestrator", () => {
  it("runs all resolvers and returns combined nodes+edges+skipped", () => {
    const table = buildSymbolTable(frags);
    const out = resolve(frags, table);
    expect(out.edges.some((e) => e.type === "USES_HOOK" && e.toUid === hook)).toBe(true);
    expect(Array.isArray(out.nodes)).toBe(true);
    expect(typeof out.skipped).toBe("number");
  });
});
