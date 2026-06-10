import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode, UnresolvedRef } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const CLASS_RE = /(?:\[(?<attrs>[^\]]*)\]\s*)*(?:public|internal|abstract|sealed|\s)*class\s+(?<name>\w+)\s*(?::\s*(?<bases>[\w\s,<>]+))?\s*\{/g;
const ROUTE_RE = /\[Route\("(?<route>[^"]+)"\)\]/;
const HTTP_RE = /\[Http(?<verb>Get|Post|Put|Delete|Patch)(?:\("(?<sub>[^"]*)"\))?\]/g;

interface ClassMatch {
  name: string;
  bases: string[];
  index: number;
  fullMatch: string;
}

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

    // Phase 1: collect all class matches so we know each class's body slice boundaries
    const classMatches: ClassMatch[] = [];
    CLASS_RE.lastIndex = 0;
    let cm: RegExpExecArray | null;
    while ((cm = CLASS_RE.exec(contents)) !== null) {
      const name = cm.groups!.name;
      const bases = (cm.groups!.bases ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      classMatches.push({ name, bases, index: cm.index, fullMatch: cm[0] });
    }

    // Phase 2: iterate collected matches
    for (let i = 0; i < classMatches.length; i++) {
      const { name, bases, index, fullMatch } = classMatches[i];
      const nextClassStart = i + 1 < classMatches.length ? classMatches[i + 1].index : undefined;
      // Body slice: from the current class match start to the next class start (or end of file)
      const bodySlice = contents.slice(index, nextClassStart ?? contents.length);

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

      // Fix 2: use \b word boundary to prevent substring matches (e.g. SubOrdersController)
      const ctorRe = new RegExp(`\\b${name}\\s*\\(([^)]*)\\)`);
      const ctor = contents.match(ctorRe);
      if (ctor) {
        const params = ctor[1].split(",").map((s) => s.trim()).filter(Boolean);
        for (const param of params) {
          const typeName = param.split(/\s+/)[0];
          if (typeName) unresolved.push({ type: "DEPENDS_ON", fromUid: classUid, target: typeName });
        }
      }

      // Map injected/private field name -> its type, for CALLS via member access.
      // Matches: `private readonly IOrderService _service;` and similar field declarations.
      const fieldType = new Map<string, string>();
      const FIELD_RE = /(?:private|protected|public|internal)\s+(?:readonly\s+)?(?<type>[\w<>]+)\s+(?<field>_?\w+)\s*[;=]/g;
      let fmatch: RegExpExecArray | null;
      FIELD_RE.lastIndex = 0;
      while ((fmatch = FIELD_RE.exec(bodySlice)) !== null) {
        fieldType.set(fmatch.groups!.field, fmatch.groups!.type);
      }
      // Also map ctor parameter names to their types so `_x = x;`-style fields resolve.
      if (ctor) {
        for (const param of ctor[1].split(",").map((s) => s.trim()).filter(Boolean)) {
          const [ptype, pname] = param.split(/\s+/);
          if (ptype && pname) fieldType.set(pname, ptype);
        }
      }
      // Detect `_field.Method(` calls; link class -> the field's type with the method name.
      const CALL_RE = /(?<field>_?\w+)\.(?<method>\w+)\s*\(/g;
      let callm: RegExpExecArray | null;
      const seenCalls = new Set<string>();
      CALL_RE.lastIndex = 0;
      while ((callm = CALL_RE.exec(bodySlice)) !== null) {
        const fieldName = callm.groups!.field;
        const method = callm.groups!.method;
        const type = fieldType.get(fieldName);
        if (!type) continue;
        const key = `${type}.${method}`;
        if (seenCalls.has(key)) continue;
        seenCalls.add(key);
        unresolved.push({ type: "CALLS", fromUid: classUid, target: type, props: { method } });
      }

      if (isController) {
        let hm: RegExpExecArray | null;
        HTTP_RE.lastIndex = 0;
        // Fix 1: scan only the body slice for this class, not the entire file
        while ((hm = HTTP_RE.exec(bodySlice)) !== null) {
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
