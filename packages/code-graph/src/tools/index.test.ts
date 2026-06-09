import { describe, it, expect } from "vitest";
import { getDependencies, getCallers, getImpactAnalysis, getFrontendToBackendChain, getApiFlow, analyzeRepository } from "./index.js";

class FakeStore {
  lastCypher = "";
  constructor(private rows: Record<string, unknown>[]) {}
  async runQuery(cypher: string) { this.lastCypher = cypher; return this.rows; }
  async initSchema() {} async upsertNode() {} async upsertEdge() {}
  async batchInsert() {} async clearGraph() {} async incrementalUpdate() {} async close() {}
}

describe("claude tools", () => {
  it("getDependencies returns JSON-serializable object", async () => {
    const store = new FakeStore([{ name: "OrderService", kind: "Service" }]);
    const out = await getDependencies(store as any, "OrdersController");
    expect(() => JSON.stringify(out)).not.toThrow();
    expect(out.symbol).toBe("OrdersController");
    expect(Array.isArray(out.dependencies)).toBe(true);
  });
  it("getImpactAnalysis returns impacted array", async () => {
    const store = new FakeStore([{ name: "OrdersController", kind: "Controller" }]);
    const out = await getImpactAnalysis(store as any, "OrderService");
    expect(out.symbol).toBe("OrderService");
    expect(Array.isArray(out.impacted)).toBe(true);
  });
  it("getFrontendToBackendChain returns chain array", async () => {
    const store = new FakeStore([{ path: ["OrderList", "GET api/orders", "OrdersController", "OrderService"] }]);
    const out = await getFrontendToBackendChain(store as any, "OrderList");
    expect(out.component).toBe("OrderList");
    expect(Array.isArray(out.chains)).toBe(true);
  });
  it("analyzeRepository returns counts object", async () => {
    const store = new FakeStore([{ label: "Component", count: 3 }]);
    const out = await analyzeRepository(store as any);
    expect(Array.isArray(out.nodeCounts)).toBe(true);
  });
  it("analyzeRepository groups by node kind property, not the base :Node label", async () => {
    const store = new FakeStore([{ label: "Component", count: 3 }]);
    await analyzeRepository(store as any);
    expect(store.lastCypher).toContain("n.kind AS label");
    expect(store.lastCypher).not.toContain("head(labels");
  });
});
