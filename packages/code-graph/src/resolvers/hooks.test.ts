import { describe, it, expect } from "vitest";
import { resolveHooks } from "./hooks.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const customHook = uid("frontend", "Hook", "useOrders.ts", "useOrders");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [
      { type: "USES_HOOK", fromUid: comp, target: "useOrders" },
      { type: "USES_HOOK", fromUid: comp, target: "useState" },
    ],
  },
  {
    file: "useOrders.ts",
    nodes: [{ uid: customHook, kind: "Hook", layer: "frontend", name: "useOrders", path: "useOrders.ts" }],
    edges: [], unresolved: [],
  },
];

describe("resolveHooks", () => {
  const table = buildSymbolTable(frags);
  const { nodes, edges } = resolveHooks(frags, table);
  it("resolves USES_HOOK to an in-repo Hook node", () => {
    expect(edges.some((e) => e.type === "USES_HOOK" && e.fromUid === comp && e.toUid === customHook)).toBe(true);
  });
  it("mints a library Hook node (backed by external) for an unknown hook and links to it", () => {
    const libHook = nodes.find((n) => n.kind === "Hook" && n.name === "useState");
    expect(libHook).toBeTruthy();
    expect(edges.some((e) => e.type === "USES_HOOK" && e.toUid === libHook!.uid)).toBe(true);
  });
});
