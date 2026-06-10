import neo4j, { type Driver } from "neo4j-driver";
import type { GraphStore, GraphNode, GraphEdge } from "@chastiefol/core";
import { SCHEMA_STATEMENTS } from "./schema.js";
import { GraphBuilder } from "./graph-builder.js";

export interface Neo4jConfig { uri: string; user: string; password: string; }

function toPlain(value: unknown): unknown {
  if (neo4j.isInt(value)) return (value as any).toNumber();
  if (Array.isArray(value)) return value.map(toPlain);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = toPlain(v);
    return out;
  }
  return value;
}

export class Neo4jClient implements GraphStore {
  private driver: Driver;
  private builder: GraphBuilder;

  constructor(cfg: Neo4jConfig) {
    this.driver = neo4j.driver(cfg.uri, neo4j.auth.basic(cfg.user, cfg.password));
    this.builder = new GraphBuilder(this);
  }

  async runQuery(cypher: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>[]> {
    const session = this.driver.session();
    try {
      const res = await session.run(cypher, params);
      return res.records.map((r) => toPlain(r.toObject()) as Record<string, unknown>);
    } finally {
      await session.close();
    }
  }

  async createNode(node: GraphNode): Promise<void> { await this.builder.upsertNode(node); }
  async createRelationship(edge: GraphEdge): Promise<void> { await this.builder.upsertEdge(edge); }

  async initSchema(): Promise<void> {
    for (const stmt of SCHEMA_STATEMENTS) await this.runQuery(stmt);
  }
  async upsertNode(node: GraphNode): Promise<void> { return this.builder.upsertNode(node); }
  async upsertEdge(edge: GraphEdge): Promise<void> { return this.builder.upsertEdge(edge); }
  async batchInsert(nodes: GraphNode[], edges: GraphEdge[]): Promise<void> { return this.builder.batchInsert(nodes, edges); }
  async clearGraph(): Promise<void> { return this.builder.clearGraph(); }
  async incrementalUpdate(changedFiles: string[], nodes: GraphNode[], edges: GraphEdge[]): Promise<void> {
    return this.builder.incrementalUpdate(changedFiles, nodes, edges);
  }
  async close(): Promise<void> { await this.driver.close(); }
}
