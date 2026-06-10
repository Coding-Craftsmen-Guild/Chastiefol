import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";

export function resolveLocalRefs(fragments: RawGraphFragment[]): GraphEdge[] {
  const allNodes: GraphNode[] = fragments.flatMap((f) => f.nodes);
  const byName = new Map<string, GraphNode[]>();
  for (const n of allNodes) {
    const list = byName.get(n.name) ?? [];
    list.push(n);
    byName.set(n.name, list);
  }
  const implementorByInterface = new Map<string, string>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "IMPLEMENTS") implementorByInterface.set(ref.target, ref.fromUid);
    }
  }

  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "IMPLEMENTS" || ref.type === "REQUESTS_API") continue;
      let toUid: string | undefined;
      if (ref.type === "DEPENDS_ON") {
        toUid = implementorByInterface.get(ref.target) ?? byName.get(ref.target)?.[0]?.uid;
      } else {
        toUid = byName.get(ref.target)?.[0]?.uid;
      }
      if (toUid) edges.push({ type: ref.type, fromUid: ref.fromUid, toUid, props: ref.props });
    }
  }
  return edges;
}
