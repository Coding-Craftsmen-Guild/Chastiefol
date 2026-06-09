import { readFileSync } from "node:fs";
import type { GraphStore, RawGraphFragment, GraphNode, GraphEdge } from "@chastiefol/core";
import { scan } from "./scanner.js";
import { pickProvider } from "./extractors/registry.js";
import { resolveLocalRefs } from "./resolve-local.js";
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

export function assemble(fragments: RawGraphFragment[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes = fragments.flatMap((f) => f.nodes);
  const edges = [
    ...fragments.flatMap((f) => f.edges),
    ...resolveLocalRefs(fragments),
    ...resolveCrossLayer(fragments),
  ];
  return { nodes, edges };
}

export async function buildGraph(root: string, store: GraphStore): Promise<{ nodeCount: number; edgeCount: number }> {
  await store.initSchema();
  await store.clearGraph();
  const fragments = extractAll(root);
  const { nodes, edges } = assemble(fragments);
  await store.batchInsert(nodes, edges);
  return { nodeCount: nodes.length, edgeCount: edges.length };
}
