import type { NodeKind, Layer } from "@chastiefol/core";

export const SCHEMA_STATEMENTS: string[] = [
  "CREATE CONSTRAINT node_uid IF NOT EXISTS FOR (n:Node) REQUIRE n.uid IS UNIQUE",
  "CREATE INDEX file_path IF NOT EXISTS FOR (f:File) ON (f.path)",
  "CREATE INDEX endpoint_rt IF NOT EXISTS FOR (e:Endpoint) ON (e.route)",
  "CREATE INDEX comp_name IF NOT EXISTS FOR (c:Component) ON (c.name)",
  "CREATE INDEX fn_name IF NOT EXISTS FOR (fn:Function) ON (fn.name)",
  "CREATE INDEX project_name IF NOT EXISTS FOR (p:Project) ON (p.name)",
  "CREATE INDEX extdep_name IF NOT EXISTS FOR (d:ExternalDependency) ON (d.name)",
];

export function labelsFor(kind: NodeKind, layer: Layer): string {
  const layerLabel = layer.charAt(0).toUpperCase() + layer.slice(1);
  return `Node:${kind}:${layerLabel}`;
}
