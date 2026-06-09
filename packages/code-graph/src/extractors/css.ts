import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const CLASS_RE = /\.([a-zA-Z_][\w-]*)/g;

export class CssProvider implements ExtractorProvider {
  readonly name = "css";
  readonly languages = ["css", "scss"];
  supports(file: ScannedFile): boolean { return file.ext === ".css" || file.ext === ".scss"; }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const classes = new Set<string>();
    let m: RegExpExecArray | null;
    CLASS_RE.lastIndex = 0;
    while ((m = CLASS_RE.exec(contents))) classes.add(m[1]);
    const u = uid(file.layer, "StyleFile", file.relPath, file.relPath);
    const node: GraphNode = {
      uid: u, kind: "StyleFile", layer: file.layer, name: file.relPath, path: file.relPath,
      props: { classes: [...classes].sort() },
    };
    return { file: file.relPath, nodes: [node], edges: [], unresolved: [] };
  }
}
