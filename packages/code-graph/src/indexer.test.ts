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
  writeFileSync(join(root, "OrderList.tsx"),
    `export default function OrderList(){ fetch("/api/orders/1"); return <div/>; }`);
  writeFileSync(join(root, "OrdersController.cs"),
    `[ApiController][Route("api/orders")] public class OrdersController : ControllerBase { private readonly IOrderService _s; public OrdersController(IOrderService s){_s=s;} [HttpGet("{id}")] public IActionResult Get(int id)=>Ok(); }`);
  writeFileSync(join(root, "OrderService.cs"),
    `public class OrderService : IOrderService { }`);
}

describe("buildGraph pipeline", () => {
  it("produces the full React->API->C# chain in the store", async () => {
    setup();
    const store = new FakeStore();
    try {
      await buildGraph(root, store as any);
      expect(store.nodes.some((n) => n.kind === "Component" && n.name === "OrderList")).toBe(true);
      const ep = store.nodes.find((n) => n.kind === "Endpoint");
      expect(ep).toBeTruthy();
      const comp = store.nodes.find((n) => n.kind === "Component")!;
      expect(store.edges.some((e) => e.type === "REQUESTS_API" && e.fromUid === comp.uid && e.toUid === ep!.uid)).toBe(true);
      const ctrl = store.nodes.find((n) => n.kind === "Controller")!;
      expect(store.edges.some((e) => e.type === "HANDLED_BY" && e.fromUid === ep!.uid && e.toUid === ctrl.uid)).toBe(true);
      const svc = store.nodes.find((n) => n.kind === "Service")!;
      expect(store.edges.some((e) => e.type === "DEPENDS_ON" && e.fromUid === ctrl.uid && e.toUid === svc.uid)).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
