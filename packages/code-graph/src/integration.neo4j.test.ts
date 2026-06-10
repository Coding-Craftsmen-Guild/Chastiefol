import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { buildGraph, Neo4jClient, getFrontendToBackendChain } from "./index.js";

const hasDb = !!process.env.NEO4J_URI || !!process.env.NEO4J_TEST;
const d = hasDb ? describe : describe.skip;

d("live Neo4j integration", () => {
  it("indexes the fixture repo and traces the React->API->C# chain", async () => {
    const store = new Neo4jClient({
      uri: process.env.NEO4J_URI ?? "bolt://localhost:7687",
      user: process.env.NEO4J_USER ?? "neo4j",
      password: process.env.NEO4J_PASSWORD ?? "testpassword",
    });
    try {
      await buildGraph(resolve("fixtures/sample-fullstack"), store);
      const chain = await getFrontendToBackendChain(store, "OrderList");
      expect(chain.chains.length).toBeGreaterThan(0);
      const path = chain.chains[0].path as string[];
      expect(path).toContain("OrderList");
      expect(path.some((p) => p.includes("OrdersController"))).toBe(true);
      expect(path).toContain("OrderService");

      // spot-check a new edge type is present in the live graph
      const renders = await store.runQuery(
        `MATCH (:Component {name:'OrderList'})-[:RENDERS]->(c:Component) RETURN c.name AS name`);
      expect(renders.some((r) => r.name === "OrderRow")).toBe(true);
    } finally {
      await store.close();
    }
  }, 60000);  // 60s timeout for live connect+index+query
});
