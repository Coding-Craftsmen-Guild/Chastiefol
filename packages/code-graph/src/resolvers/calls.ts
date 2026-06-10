import type { RawGraphFragment, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

function resolveRelative(fromFile: string, spec: string): string {
  const parts = fromFile.split("/").slice(0, -1);
  for (const seg of spec.split("/")) {
    if (seg === "." || seg === "") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

/**
 * Resolve CALLS refs with a correctness-first precision rule:
 *  (a) same-file: target defined in the same file -> link.
 *  (b) imported: ref.props.imported && fromModule resolves to an indexed file defining the name -> link.
 *  (c) C# field dispatch: target is a type name (props.method present, no `imported`) -> link to that type's node.
 * Anything ambiguous (cross-file name match without an import) is dropped and counted.
 */
export function resolveCalls(
  fragments: RawGraphFragment[],
  table: SymbolTable,
): { edges: GraphEdge[]; skipped: number } {
  // Build stem->canonical-path from File nodes first, then fill gaps from any node's path.
  // This handles cases where a module has no explicit File node but has function/class nodes.
  const fileByStem = new Map<string, string>();
  for (const n of table.allNodes()) {
    const stem = n.path.replace(/\.[^./]+$/, "");
    if (!fileByStem.has(stem)) fileByStem.set(stem, n.path);
    if (n.kind === "File") fileByStem.set(stem, n.path); // File node wins
  }

  // Build interface->implementor map for C# interface dispatch resolution.
  const implementorByInterface = new Map<string, string>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "IMPLEMENTS") implementorByInterface.set(ref.target, ref.fromUid);
    }
  }

  const edges: GraphEdge[] = [];
  let skipped = 0;

  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "CALLS") continue;
      // (c) C# field-dispatch: target is a type name (possibly an interface) -> resolve to the
      //     implementing class node, falling back to a direct name lookup.
      if (ref.props && "method" in ref.props && !("imported" in ref.props)) {
        const toUid = implementorByInterface.get(ref.target) ?? table.byName(ref.target)[0]?.uid;
        if (toUid) edges.push({ type: "CALLS", fromUid: ref.fromUid, toUid, props: ref.props });
        else skipped++;
        continue;
      }
      // (a) same-file
      const sameFile = table.byFileAndName(f.file, ref.target);
      if (sameFile) {
        edges.push({ type: "CALLS", fromUid: ref.fromUid, toUid: sameFile.uid, props: ref.props });
        continue;
      }
      // (b) imported
      if (ref.props?.imported === true && typeof ref.props.fromModule === "string" && ref.props.fromModule.startsWith(".")) {
        const stem = resolveRelative(f.file, ref.props.fromModule);
        const targetFile = fileByStem.get(stem);
        if (targetFile) {
          const sym = table.byFileAndName(targetFile, ref.target);
          if (sym) { edges.push({ type: "CALLS", fromUid: ref.fromUid, toUid: sym.uid, props: ref.props }); continue; }
        }
      }
      skipped++;
    }
  }
  return { edges, skipped };
}
