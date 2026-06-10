import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildGraph } from "./indexer.js";
import type { GraphNode, GraphEdge } from "@chastiefol/core";

class FakeStore {
  nodes: GraphNode[] = []; edges: GraphEdge[] = [];
  async initSchema() {}
  async upsertNode(n: GraphNode) { this.nodes.push(n); }
  async upsertEdge(e: GraphEdge) { this.edges.push(e); }
  async batchInsert(n: GraphNode[], e: GraphEdge[]) { this.nodes.push(...n); this.edges.push(...e); }
  async clearGraph() { this.nodes = []; this.edges = []; }
  async incrementalUpdate() {}
  async runQuery() { return []; }
  async close() {}
}

let root: string;
function setup() {
  root = mkdtempSync(join(tmpdir(), "idx-"));
  writeFileSync(join(root, "OrderRow.tsx"),
    `export default function OrderRow(){ return <li className="row"/>; }`);
  writeFileSync(join(root, "useOrders.ts"),
    `function fmt(x){ return x; }\nexport function useOrders(){ return fmt(1); }`);
  writeFileSync(join(root, "OrderList.tsx"),
    `import { useState } from "react";\nimport OrderRow from "./OrderRow";\nimport { useOrders } from "./useOrders";\n` +
    `export default function OrderList(){ const d = useOrders(); useState(0); fetch("/api/orders/1"); return <div className="orders"><OrderRow/></div>; }`);
  writeFileSync(join(root, "orders.css"), `.orders { color: red; } .row { padding: 1px; }`);
  writeFileSync(join(root, "OrdersController.cs"),
    `[ApiController][Route("api/orders")] public class OrdersController : ControllerBase { private readonly IOrderService _service; public OrdersController(IOrderService service){_service=service;} [HttpGet("{id}")] public IActionResult Get(int id)=>Ok(_service.Find(id)); }`);
  writeFileSync(join(root, "OrderService.cs"),
    `public class OrderService : IOrderService { public object Find(int id)=>new{id}; }`);
}

describe("buildGraph full vocabulary", () => {
  it("produces all node kinds and the full edge set", async () => {
    setup();
    const store = new FakeStore();
    try {
      await buildGraph(root, store as any);
      const kinds = new Set(store.nodes.map((n) => n.kind));
      const types = new Set(store.edges.map((e) => e.type));
      for (const k of ["Project","Folder","File","Component","Hook","Function","Controller","Service","Endpoint","StyleFile","Module","ExternalDependency"]) {
        expect(kinds.has(k as any), `missing node kind ${k}`).toBe(true);
      }
      for (const t of ["CONTAINS","REQUESTS_API","HANDLED_BY","DEPENDS_ON","CALLS","RENDERS","USES_HOOK","STYLES_WITH","EXPORTS","IMPORTS"]) {
        expect(types.has(t as any), `missing edge ${t}`).toBe(true);
      }
      const comp = store.nodes.find((n) => n.kind === "Component" && n.name === "OrderList")!;
      const ep = store.nodes.find((n) => n.kind === "Endpoint")!;
      expect(store.edges.some((e) => e.type === "REQUESTS_API" && e.fromUid === comp.uid && e.toUid === ep.uid)).toBe(true);
      const row = store.nodes.find((n) => n.kind === "Component" && n.name === "OrderRow")!;
      expect(store.edges.some((e) => e.type === "RENDERS" && e.fromUid === comp.uid && e.toUid === row.uid)).toBe(true);
      const useOrders = store.nodes.find((n) => n.kind === "Hook" && n.name === "useOrders")!;
      expect(store.edges.some((e) => e.type === "CALLS" && e.fromUid === comp.uid && e.toUid === useOrders.uid)).toBe(true);
      const fmt = store.nodes.find((n) => n.kind === "Function" && n.name === "fmt")!;
      expect(store.edges.some((e) => e.type === "CALLS" && e.toUid === fmt.uid)).toBe(true);
      const css = store.nodes.find((n) => n.kind === "StyleFile")!;
      expect(store.edges.some((e) => e.type === "STYLES_WITH" && e.toUid === css.uid)).toBe(true);
      const ctrl = store.nodes.find((n) => n.kind === "Controller")!;
      const svc = store.nodes.find((n) => n.kind === "Service")!;
      expect(store.edges.some((e) => e.type === "CALLS" && e.fromUid === ctrl.uid && e.toUid === svc.uid)).toBe(true);
      const uids = store.nodes.map((n) => n.uid);
      expect(uids.length).toBe(new Set(uids).size);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
