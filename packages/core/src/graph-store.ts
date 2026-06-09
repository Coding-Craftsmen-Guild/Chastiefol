import type { GraphNode, GraphEdge } from "./types.js";

export interface GraphStore {
  /** Apply schema (constraints/indexes). Idempotent. */
  initSchema(): Promise<void>;
  upsertNode(node: GraphNode): Promise<void>;
  upsertEdge(edge: GraphEdge): Promise<void>;
  batchInsert(nodes: GraphNode[], edges: GraphEdge[]): Promise<void>;
  /** Remove all graph data for this project. */
  clearGraph(): Promise<void>;
  /** Replace all nodes/edges originating from the given files, then insert fresh. */
  incrementalUpdate(changedFiles: string[], nodes: GraphNode[], edges: GraphEdge[]): Promise<void>;
  /** Run a read query, returning plain JSON rows. */
  runQuery(cypher: string, params?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  close(): Promise<void>;
}
