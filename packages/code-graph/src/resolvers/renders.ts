import type { RawGraphFragment, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolve RENDERS refs to a Component node by name. If ambiguous (>1 component), drop it. */
export function resolveRenders(fragments: RawGraphFragment[], table: SymbolTable): GraphEdge[] {
  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "RENDERS") continue;
      const candidates = table.componentsByName(ref.target);
      if (candidates.length === 1) {
        edges.push({ type: "RENDERS", fromUid: ref.fromUid, toUid: candidates[0].uid, props: ref.props });
      }
    }
  }
  return edges;
}
