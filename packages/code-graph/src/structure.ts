import type { RawGraphFragment, GraphNode, GraphEdge } from "@chastiefol/core";
import { uid } from "@chastiefol/core";
import { basename } from "node:path";

/**
 * Build the containment tree: Project -> Folder(s) -> File(s) -> symbol(s).
 * Folders are derived from File paths. File and symbol nodes come from fragments.
 */
export function buildStructureTree(
  root: string,
  fragments: RawGraphFragment[],
  stacks: string[],
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  const projectName = basename(root) || "project";
  const project: GraphNode = {
    uid: uid("shared", "Project", root, projectName), kind: "Project", layer: "shared",
    name: projectName, path: root, props: { stacks },
  };
  nodes.push(project);

  const folderUid = (p: string) => uid("shared", "Folder", p, p);
  const folders = new Map<string, GraphNode>();
  const ensureFolder = (p: string): GraphNode => {
    let n = folders.get(p);
    if (!n) {
      n = { uid: folderUid(p), kind: "Folder", layer: "shared", name: basename(p) || p, path: p };
      folders.set(p, n);
      nodes.push(n);
    }
    return n;
  };

  // Always emit a root folder representing the project root directory itself.
  // This guarantees at least one Folder node even for flat (single-level) projects.
  const rootFolder = ensureFolder(".");
  rootFolder.path = root;
  rootFolder.name = projectName;
  edges.push({ type: "CONTAINS", fromUid: project.uid, toUid: rootFolder.uid });

  const contains = (fromUid: string, toUid: string) => {
    edges.push({ type: "CONTAINS", fromUid, toUid });
  };

  for (const f of fragments) {
    const fileNode = f.nodes.find((n) => n.kind === "File");
    if (!fileNode) continue;
    const parts = f.file.split("/");
    const dirParts = parts.slice(0, -1);

    let parentUid = rootFolder.uid;
    let acc = "";
    for (const seg of dirParts) {
      acc = acc ? `${acc}/${seg}` : seg;
      const folder = ensureFolder(acc);
      contains(parentUid, folder.uid);
      parentUid = folder.uid;
    }
    contains(parentUid, fileNode.uid);

    for (const n of f.nodes) {
      if (n.uid !== fileNode.uid) contains(fileNode.uid, n.uid);
    }
  }

  // dedupe CONTAINS edges (folder chains repeat across files)
  const seen = new Set<string>();
  const deduped = edges.filter((e) => {
    const k = `${e.fromUid}->${e.toUid}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  return { nodes, edges: deduped };
}
