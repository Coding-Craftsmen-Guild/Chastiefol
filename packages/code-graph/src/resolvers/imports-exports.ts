import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";
import { uid } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

function isRelative(spec: string): boolean {
  return spec.startsWith(".") || spec.startsWith("/");
}

function resolveRelative(fromFile: string, spec: string): string {
  const parts = fromFile.split("/").slice(0, -1);
  for (const seg of spec.split("/")) {
    if (seg === "." || seg === "") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

export function resolveImportsExports(
  fragments: RawGraphFragment[],
  table: SymbolTable,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const externalByName = new Map<string, GraphNode>();
  const moduleByFile = new Map<string, GraphNode>();

  const ensureExternal = (name: string): GraphNode => {
    let n = externalByName.get(name);
    if (!n) {
      n = { uid: uid("shared", "ExternalDependency", name, name), kind: "ExternalDependency", layer: "shared", name, path: name };
      externalByName.set(name, n);
      nodes.push(n);
    }
    return n;
  };

  const fileByStem = new Map<string, GraphNode>();
  for (const n of table.allNodes()) {
    if (n.kind === "File") fileByStem.set(n.path.replace(/\.[^./]+$/, ""), n);
  }

  for (const f of fragments) {
    const fileNode = f.nodes.find((n) => n.kind === "File");
    for (const ref of f.unresolved) {
      if (ref.type === "IMPORTS") {
        if (isRelative(ref.target)) {
          const stem = resolveRelative(f.file, ref.target);
          const target = fileByStem.get(stem);
          if (target) edges.push({ type: "IMPORTS", fromUid: ref.fromUid, toUid: target.uid });
        } else {
          const pkg = ref.target.startsWith("@") ? ref.target.split("/").slice(0, 2).join("/") : ref.target.split("/")[0];
          const ext = ensureExternal(pkg);
          edges.push({ type: "IMPORTS", fromUid: ref.fromUid, toUid: ext.uid });
        }
      } else if (ref.type === "EXPORTS") {
        const symbol = table.byFileAndName(f.file, ref.target);
        if (symbol) edges.push({ type: "EXPORTS", fromUid: ref.fromUid, toUid: symbol.uid });
        if (fileNode && !moduleByFile.has(f.file)) {
          const mod: GraphNode = { uid: uid(fileNode.layer, "Module", f.file, f.file), kind: "Module",
            layer: fileNode.layer, name: f.file, path: f.file };
          moduleByFile.set(f.file, mod);
          nodes.push(mod);
        }
      }
    }
  }
  return { nodes, edges };
}
