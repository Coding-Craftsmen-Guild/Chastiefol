import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode, UnresolvedRef } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const CLASS_RE = /(?:\[(?<attrs>[^\]]*)\]\s*)*(?:public|internal|abstract|sealed|\s)*class\s+(?<name>\w+)\s*(?::\s*(?<bases>[\w\s,<>]+))?\s*\{/g;
const ROUTE_RE = /\[Route\("(?<route>[^"]+)"\)\]/;
const HTTP_RE = /\[Http(?<verb>Get|Post|Put|Delete|Patch)(?:\("(?<sub>[^"]*)"\))?\]/g;

export class CSharpProvider implements ExtractorProvider {
  readonly name = "csharp";
  readonly languages = ["csharp"];

  supports(file: ScannedFile): boolean {
    return file.ext === ".cs";
  }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const nodes: GraphNode[] = [];
    const unresolved: UnresolvedRef[] = [];

    const fileUid = uid(file.layer, "File", file.relPath, file.relPath);
    nodes.push({ uid: fileUid, kind: "File", layer: file.layer, name: file.relPath, path: file.relPath });

    let cm: RegExpExecArray | null;
    CLASS_RE.lastIndex = 0;
    while ((cm = CLASS_RE.exec(contents)) !== null) {
      const name = cm.groups!.name;
      const bases = (cm.groups!.bases ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      // cm[0] is the full match and includes all attribute lines preceding the class keyword
      const fullMatch = cm[0];
      const isController = /\[ApiController\]/.test(fullMatch) || /Controller$/.test(name) || bases.some((b) => /Controller/.test(b));
      const isService = /Service$/.test(name);
      const kind: GraphNode["kind"] = isController ? "Controller" : isService ? "Service" : "Class";

      const routeMatch = fullMatch.match(ROUTE_RE);
      const routePrefix = routeMatch?.groups?.route ?? "";

      const classUid = uid(file.layer, kind, file.relPath, name);
      nodes.push({
        uid: classUid, kind, layer: file.layer, name, path: file.relPath,
        props: isController ? { routePrefix } : {},
      });

      for (const b of bases) {
        const isInterface = /^I[A-Z]/.test(b);
        unresolved.push({ type: isInterface ? "IMPLEMENTS" : "EXTENDS", fromUid: classUid, target: b });
      }

      const ctorRe = new RegExp(`${name}\\s*\\(([^)]*)\\)`);
      const ctor = contents.match(ctorRe);
      if (ctor) {
        const params = ctor[1].split(",").map((s) => s.trim()).filter(Boolean);
        for (const param of params) {
          const typeName = param.split(/\s+/)[0];
          if (typeName) unresolved.push({ type: "DEPENDS_ON", fromUid: classUid, target: typeName });
        }
      }

      if (isController) {
        let hm: RegExpExecArray | null;
        HTTP_RE.lastIndex = 0;
        while ((hm = HTTP_RE.exec(contents)) !== null) {
          const verb = hm.groups!.verb.toUpperCase();
          const sub = hm.groups!.sub ?? "";
          const route = [routePrefix, sub].filter(Boolean).join("/");
          const epUid = uid(file.layer, "Endpoint", file.relPath, `${verb} ${route}`);
          nodes.push({
            uid: epUid, kind: "Endpoint", layer: file.layer, name: `${verb} ${route}`, path: file.relPath,
            props: { method: verb, route, controller: name },
          });
          unresolved.push({ type: "HANDLED_BY", fromUid: epUid, target: name });
        }
      }
    }

    return { file: file.relPath, nodes, edges: [], unresolved };
  }
}
