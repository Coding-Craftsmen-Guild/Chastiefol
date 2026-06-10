import type { GraphNode, GraphEdge } from "./types.js";

export interface GraphStore {
  /** Apply schema (constraints/indexes). Idempotent. */
  initSchema(): Promise<void>;
  /** Insert or update a single node by uid (idempotent). */
  upsertNode(node: GraphNode): Promise<void>;
  /** Insert or update a single relationship between two nodes (idempotent). */
  upsertEdge(edge: GraphEdge): Promise<void>;
  /** Bulk upsert nodes then edges. Not transactional across the whole batch. */
  batchInsert(nodes: GraphNode[], edges: GraphEdge[]): Promise<void>;
  /** Remove all graph data for this project. */
  clearGraph(): Promise<void>;
  /** Replace all nodes/edges originating from the given files, then insert fresh. */
  incrementalUpdate(changedFiles: string[], nodes: GraphNode[], edges: GraphEdge[]): Promise<void>;
  /** Run a read query, returning plain JSON rows. */
  runQuery(cypher: string, params?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  /** Release the underlying connection. Safe to call once after use. */
  close(): Promise<void>;
}
