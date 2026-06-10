import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode, UnresolvedRef } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const SCRIPT_RE = /<script[^>]*\bsrc=["']([^"']+)["']/gi;
const LINK_RE = /<link[^>]*\bhref=["']([^"']+)["']/gi;
const CLASS_ATTR_RE = /\bclass=["']([^"']+)["']/gi;

export class HtmlProvider implements ExtractorProvider {
  readonly name = "html";
  readonly languages = ["html"];
  supports(file: ScannedFile): boolean { return file.ext === ".html"; }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const nodes: GraphNode[] = [];
    const unresolved: UnresolvedRef[] = [];
    const u = uid(file.layer, "Template", file.relPath, file.relPath);
    nodes.push({ uid: u, kind: "Template", layer: file.layer, name: file.relPath, path: file.relPath });
    let m: RegExpExecArray | null;
    SCRIPT_RE.lastIndex = 0;
    while ((m = SCRIPT_RE.exec(contents))) unresolved.push({ type: "IMPORTS", fromUid: u, target: m[1] });
    LINK_RE.lastIndex = 0;
    while ((m = LINK_RE.exec(contents))) unresolved.push({ type: "STYLES_WITH", fromUid: u, target: m[1] });
    CLASS_ATTR_RE.lastIndex = 0;
    while ((m = CLASS_ATTR_RE.exec(contents))) {
      for (const cls of m[1].split(/\s+/).filter(Boolean)) {
        unresolved.push({ type: "STYLES_WITH", fromUid: u, target: cls });
      }
    }
    return { file: file.relPath, nodes, edges: [], unresolved };
  }
}
