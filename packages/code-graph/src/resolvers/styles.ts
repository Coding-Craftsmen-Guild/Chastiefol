import type { RawGraphFragment, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolve STYLES_WITH class targets to the StyleFile(s) defining that class. */
export function resolveStyles(fragments: RawGraphFragment[], table: SymbolTable): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "STYLES_WITH") continue;
      for (const owner of table.styleClassOwners(ref.target)) {
        const key = `${ref.fromUid}->${owner.uid}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ type: "STYLES_WITH", fromUid: ref.fromUid, toUid: owner.uid, props: { class: ref.target } });
      }
    }
  }
  return edges;
}
