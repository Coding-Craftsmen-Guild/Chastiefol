import { readFileSync } from "node:fs";
import type { GraphStore, RawGraphFragment, GraphNode, GraphEdge } from "@chastiefol/core";
import { scan } from "./scanner.js";
import { buildSnapshot } from "@chastiefol/runtime";
import { pickProvider } from "./extractors/registry.js";
import { buildSymbolTable } from "./symbol-table.js";
import { buildStructureTree } from "./structure.js";
import { resolve } from "./resolvers/index.js";
import { resolveCrossLayer } from "./resolver.js";

export function extractAll(root: string): RawGraphFragment[] {
  const fragments: RawGraphFragment[] = [];
  for (const file of scan(root)) {
    const provider = pickProvider(file);
    if (!provider) continue;
    const contents = readFileSync(file.path, "utf8");
    fragments.push(provider.extract(file, contents));
  }
  return fragments;
}

function dedupeByUid(nodes: GraphNode[]): GraphNode[] {
  const seen = new Map<string, GraphNode>();
  for (const n of nodes) if (!seen.has(n.uid)) seen.set(n.uid, n);
  return [...seen.values()];
}

export function assemble(root: string, fragments: RawGraphFragment[]): { nodes: GraphNode[]; edges: GraphEdge[]; skipped: number } {
  const table = buildSymbolTable(fragments);
  const stacks = buildSnapshot(root).stacks;
  const tree = buildStructureTree(root, fragments, stacks);
  const res = resolve(fragments, table);
  const cross = resolveCrossLayer(fragments);

  const nodes = dedupeByUid([...fragments.flatMap((f) => f.nodes), ...tree.nodes, ...res.nodes]);
  const edges: GraphEdge[] = [...fragments.flatMap((f) => f.edges), ...tree.edges, ...res.edges, ...cross];
  return { nodes, edges, skipped: res.skipped };
}

export async function buildGraph(root: string, store: GraphStore): Promise<{ nodeCount: number; edgeCount: number; skipped: number }> {
  await store.initSchema();
  await store.clearGraph();
  const fragments = extractAll(root);
  const { nodes, edges, skipped } = assemble(root, fragments);
  await store.batchInsert(nodes, edges);
  return { nodeCount: nodes.length, edgeCount: edges.length, skipped };
}
