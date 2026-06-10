import type { RawGraphFragment, GraphNode } from "@chastiefol/core";

export interface SymbolTable {
  byName(name: string): GraphNode[];
  byFileAndName(file: string, name: string): GraphNode | undefined;
  componentsByName(name: string): GraphNode[];
  functionsByName(name: string): GraphNode[];
  styleClassOwners(className: string): GraphNode[];
  exportedFrom(file: string): string[];
  allNodes(): GraphNode[];
}

export function buildSymbolTable(fragments: RawGraphFragment[]): SymbolTable {
  const all: GraphNode[] = fragments.flatMap((f) => f.nodes);

  const byNameMap = new Map<string, GraphNode[]>();
  const byFileName = new Map<string, GraphNode>();
  for (const n of all) {
    (byNameMap.get(n.name) ?? byNameMap.set(n.name, []).get(n.name)!).push(n);
    byFileName.set(`${n.path}::${n.name}`, n);
  }

  const styleOwners = new Map<string, GraphNode[]>();
  for (const n of all) {
    if (n.kind === "StyleFile" && Array.isArray(n.props?.classes)) {
      for (const cls of n.props!.classes as string[]) {
        (styleOwners.get(cls) ?? styleOwners.set(cls, []).get(cls)!).push(n);
      }
    }
  }

  const exportsByFile = new Map<string, string[]>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "EXPORTS") {
        (exportsByFile.get(f.file) ?? exportsByFile.set(f.file, []).get(f.file)!).push(ref.target);
      }
    }
  }

  const ofKind = (name: string, kind: GraphNode["kind"]) =>
    (byNameMap.get(name) ?? []).filter((n) => n.kind === kind);

  return {
    byName: (name) => byNameMap.get(name) ?? [],
    byFileAndName: (file, name) => byFileName.get(`${file}::${name}`),
    componentsByName: (name) => ofKind(name, "Component"),
    functionsByName: (name) => ofKind(name, "Function"),
    styleClassOwners: (className) => styleOwners.get(className) ?? [],
    exportedFrom: (file) => exportsByFile.get(file) ?? [],
    allNodes: () => all,
  };
}
