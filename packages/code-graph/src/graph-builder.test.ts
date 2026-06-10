import { describe, it, expect } from "vitest";
import { GraphBuilder } from "./graph-builder.js";
import type { GraphNode, GraphEdge } from "@chastiefol/core";

class FakeStore {
  queries: { cypher: string; params?: Record<string, unknown> }[] = [];
  async initSchema() {}
  async runQuery(cypher: string, params?: Record<string, unknown>) {
    this.queries.push({ cypher, params });
    return [];
  }
  async close() {}
}

const node: GraphNode = { uid: "u1", kind: "Service", layer: "backend", name: "OrderService", path: "OrderService.cs" };
const edge: GraphEdge = { type: "DEPENDS_ON", fromUid: "u1", toUid: "u2" };

describe("GraphBuilder", () => {
  it("upsertNode issues a MERGE on uid with additive labels", async () => {
    const store = new FakeStore();
    const gb = new GraphBuilder(store as any);
    await gb.upsertNode(node);
    const q = store.queries.at(-1)!;
    expect(q.cypher).toMatch(/MERGE/);
    expect(q.cypher).toMatch(/uid/);
    expect(q.params?.uid).toBe("u1");
  });
  it("upsertEdge issues a MERGE relationship between two uids", async () => {
    const store = new FakeStore();
    const gb = new GraphBuilder(store as any);
    await gb.upsertEdge(edge);
    const q = store.queries.at(-1)!;
    expect(q.cypher).toMatch(/DEPENDS_ON/);
    expect(q.params?.from).toBe("u1");
    expect(q.params?.to).toBe("u2");
  });
  it("clearGraph deletes all :Node", async () => {
    const store = new FakeStore();
    const gb = new GraphBuilder(store as any);
    await gb.clearGraph();
    expect(store.queries.at(-1)!.cypher).toMatch(/DETACH DELETE/);
  });
  it("upsertNode includes kind in the stored props (not just labels)", async () => {
    const store = new FakeStore();
    const gb = new GraphBuilder(store as any);
    await gb.upsertNode(node);
    const q = store.queries.at(-1)!;
    const props = q.params?.props as Record<string, unknown>;
    expect(props.kind).toBe("Service");
  });
});
