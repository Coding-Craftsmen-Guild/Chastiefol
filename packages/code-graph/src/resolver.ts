import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";

/** Convert a concrete url path or a route template to a comparable segment pattern. */
function normalizeRoute(path: string): string[] {
  return path
    .replace(/^https?:\/\/[^/]+/, "")
    .split("?")[0]
    .split("/")
    .filter(Boolean)
    .map((seg) => (/^\{.+\}$/.test(seg) || /^\d+$/.test(seg) ? "*" : seg.toLowerCase()));
}

function routeMatches(urlPath: string, template: string): boolean {
  const a = normalizeRoute(urlPath);
  const b = normalizeRoute(template);
  if (a.length !== b.length) return false;
  return a.every((seg, i) => seg === b[i] || seg === "*" || b[i] === "*");
}

export function resolveCrossLayer(fragments: RawGraphFragment[]): GraphEdge[] {
  const endpoints: GraphNode[] = [];
  for (const f of fragments) for (const n of f.nodes) if (n.kind === "Endpoint") endpoints.push(n);

  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "REQUESTS_API") continue;
      const match = endpoints.find((ep) => routeMatches(ref.target, String(ep.props?.route ?? "")));
      if (match) {
        edges.push({ type: "REQUESTS_API", fromUid: ref.fromUid, toUid: match.uid, props: { url: ref.target } });
      }
    }
  }
  return edges;
}
