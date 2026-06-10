import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";
import { uid } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolve USES_HOOK to an in-repo Hook node, or mint a library Hook node for unknown hooks. */
export function resolveHooks(
  fragments: RawGraphFragment[],
  table: SymbolTable,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const libHookByName = new Map<string, GraphNode>();

  const ensureLibHook = (name: string): GraphNode => {
    let n = libHookByName.get(name);
    if (!n) {
      n = { uid: uid("shared", "Hook", `lib:${name}`, name), kind: "Hook", layer: "shared", name, path: `lib:${name}`,
            props: { library: true } };
      libHookByName.set(name, n);
      nodes.push(n);
    }
    return n;
  };

  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "USES_HOOK") continue;
      const inRepo = table.byName(ref.target).find((n) => n.kind === "Hook");
      const target = inRepo ?? ensureLibHook(ref.target);
      edges.push({ type: "USES_HOOK", fromUid: ref.fromUid, toUid: target.uid });
      // In-repo hook calls also emit a CALLS edge so the call graph is complete.
      if (inRepo) edges.push({ type: "CALLS", fromUid: ref.fromUid, toUid: inRepo.uid });
    }
  }
  return { nodes, edges };
}
