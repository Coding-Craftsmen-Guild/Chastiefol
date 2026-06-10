import { describe, it, expect } from "vitest";
import { resolveBackend } from "./backend.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const epUid = uid("backend", "Endpoint", "OrdersController.cs", "GET api/orders");
const ctrlUid = uid("backend", "Controller", "OrdersController.cs", "OrdersController");
const svcUid = uid("backend", "Service", "OrderService.cs", "OrderService");

const frags: RawGraphFragment[] = [
  {
    file: "OrdersController.cs",
    nodes: [
      { uid: ctrlUid, kind: "Controller", layer: "backend", name: "OrdersController", path: "OrdersController.cs", props: { routePrefix: "api/orders" } },
      { uid: epUid, kind: "Endpoint", layer: "backend", name: "GET api/orders", path: "OrdersController.cs", props: { method: "GET", route: "api/orders", controller: "OrdersController" } },
    ],
    edges: [],
    unresolved: [
      { type: "HANDLED_BY", fromUid: epUid, target: "OrdersController" },
      { type: "DEPENDS_ON", fromUid: ctrlUid, target: "IOrderService" },
    ],
  },
  {
    file: "OrderService.cs",
    nodes: [{ uid: svcUid, kind: "Service", layer: "backend", name: "OrderService", path: "OrderService.cs" }],
    edges: [],
    unresolved: [{ type: "IMPLEMENTS", fromUid: svcUid, target: "IOrderService" }],
  },
];

describe("resolveBackend", () => {
  const table = buildSymbolTable(frags);
  const edges = resolveBackend(frags, table);
  it("resolves HANDLED_BY endpoint->controller", () => {
    expect(edges.some((e) => e.type === "HANDLED_BY" && e.fromUid === epUid && e.toUid === ctrlUid)).toBe(true);
  });
  it("resolves DEPENDS_ON to implementing service via interface", () => {
    expect(edges.some((e) => e.type === "DEPENDS_ON" && e.fromUid === ctrlUid && e.toUid === svcUid)).toBe(true);
  });
  it("does not emit an IMPLEMENTS edge when the interface has no node", () => {
    expect(edges.filter((e) => e.type === "IMPLEMENTS")).toEqual([]);
  });
});
