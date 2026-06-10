import type { RawGraphFragment, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolves HANDLED_BY, DEPENDS_ON, EXTENDS, IMPLEMENTS edges (backend structure). */
export function resolveBackend(fragments: RawGraphFragment[], table: SymbolTable): GraphEdge[] {
  const implementorByInterface = new Map<string, string>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "IMPLEMENTS") implementorByInterface.set(ref.target, ref.fromUid);
    }
  }

  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "DEPENDS_ON") {
        const toUid = implementorByInterface.get(ref.target) ?? table.byName(ref.target)[0]?.uid;
        if (toUid) edges.push({ type: "DEPENDS_ON", fromUid: ref.fromUid, toUid, props: ref.props });
      } else if (ref.type === "HANDLED_BY" || ref.type === "EXTENDS") {
        const toUid = table.byName(ref.target)[0]?.uid;
        if (toUid) edges.push({ type: ref.type, fromUid: ref.fromUid, toUid, props: ref.props });
      } else if (ref.type === "IMPLEMENTS") {
        const toUid = table.byName(ref.target)[0]?.uid;
        if (toUid) edges.push({ type: "IMPLEMENTS", fromUid: ref.fromUid, toUid, props: ref.props });
      }
    }
  }
  return edges;
}
