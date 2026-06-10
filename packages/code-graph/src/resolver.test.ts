import { describe, it, expect } from "vitest";
import { resolveCrossLayer } from "./resolver.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const compUid = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const epUid = uid("backend", "Endpoint", "OrdersController.cs", "GET api/orders/{id}");

const frontend: RawGraphFragment = {
  file: "OrderList.tsx",
  nodes: [{ uid: compUid, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
  edges: [],
  unresolved: [{ type: "REQUESTS_API", fromUid: compUid, target: "/api/orders/123" }],
};
const backend: RawGraphFragment = {
  file: "OrdersController.cs",
  nodes: [{ uid: epUid, kind: "Endpoint", layer: "backend", name: "GET api/orders/{id}", path: "OrdersController.cs",
            props: { method: "GET", route: "api/orders/{id}", controller: "OrdersController" } }],
  edges: [],
  unresolved: [],
};

describe("resolveCrossLayer", () => {
  it("matches a frontend API url to a backend endpoint route template (REQUESTS_API edge)", () => {
    const edges = resolveCrossLayer([frontend, backend]);
    const link = edges.find((e) => e.type === "REQUESTS_API");
    expect(link?.fromUid).toBe(compUid);
    expect(link?.toUid).toBe(epUid);
  });
});
