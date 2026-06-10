import type { RawGraphFragment, GraphNode, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";
import { resolveBackend } from "./backend.js";
import { resolveImportsExports } from "./imports-exports.js";
import { resolveCalls } from "./calls.js";
import { resolveRenders } from "./renders.js";
import { resolveHooks } from "./hooks.js";
import { resolveStyles } from "./styles.js";

export function resolve(
  fragments: RawGraphFragment[],
  table: SymbolTable,
): { nodes: GraphNode[]; edges: GraphEdge[]; skipped: number } {
  const ie = resolveImportsExports(fragments, table);
  const calls = resolveCalls(fragments, table);
  const hooks = resolveHooks(fragments, table);

  const nodes: GraphNode[] = [...ie.nodes, ...hooks.nodes];
  const edges: GraphEdge[] = [
    ...resolveBackend(fragments, table),
    ...ie.edges,
    ...calls.edges,
    ...resolveRenders(fragments, table),
    ...hooks.edges,
    ...resolveStyles(fragments, table),
  ];
  return { nodes, edges, skipped: calls.skipped };
}
