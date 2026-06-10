import type { GraphNode, GraphEdge } from "@chastiefol/core";
import { labelsFor } from "./schema.js";

/** Minimal surface GraphBuilder needs from a store. */
export interface QueryRunner {
  runQuery(cypher: string, params?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
}

export class GraphBuilder {
  constructor(private store: QueryRunner) {}

  async upsertNode(node: GraphNode): Promise<void> {
    const labels = labelsFor(node.kind, node.layer);
    const props = { ...(node.props ?? {}), uid: node.uid, kind: node.kind, name: node.name, path: node.path, layer: node.layer };
    await this.store.runQuery(
      `MERGE (n:${labels} {uid: $uid}) SET n += $props`,
      { uid: node.uid, props },
    );
  }

  async upsertEdge(edge: GraphEdge): Promise<void> {
    await this.store.runQuery(
      `MATCH (a:Node {uid: $from}) MATCH (b:Node {uid: $to})
       MERGE (a)-[r:${edge.type}]->(b) SET r += $props`,
      { from: edge.fromUid, to: edge.toUid, props: edge.props ?? {} },
    );
  }

  async batchInsert(nodes: GraphNode[], edges: GraphEdge[]): Promise<void> {
    for (const n of nodes) await this.upsertNode(n);
    for (const e of edges) await this.upsertEdge(e);
  }

  async clearGraph(): Promise<void> {
    await this.store.runQuery(`MATCH (n:Node) DETACH DELETE n`);
  }

  async incrementalUpdate(changedFiles: string[], nodes: GraphNode[], edges: GraphEdge[]): Promise<void> {
    if (changedFiles.length > 0) {
      await this.store.runQuery(
        `MATCH (n:Node) WHERE n.path IN $paths DETACH DELETE n`,
        { paths: changedFiles },
      );
    }
    await this.batchInsert(nodes, edges);
  }
}
