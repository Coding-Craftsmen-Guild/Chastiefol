# Full Vocabulary Emission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Emit the remaining declared vocabulary — nodes `Project/Folder/Hook/Module/ExternalDependency` and edges `CONTAINS/CALLS/RENDERS/USES_HOOK/STYLES_WITH/EXPORTS/IMPORTS/IMPLEMENTS` — so the Neo4j code graph is production-complete.

**Architecture:** Extractors gain new node/ref emissions (Hook, RENDERS, EXPORTS, CALLS, STYLES_WITH). A new `SymbolTable` is built once from all fragments; the monolithic `resolveLocalRefs` is refactored into focused per-edge resolver functions that apply a correctness-first precision rule (resolve only same-file or imported-name targets; drop ambiguous matches). A new `buildStructureTree` mints `Project`/`Folder` nodes and `CONTAINS` edges from the snapshot. The indexer's `assemble` orchestrates symbol table → structure tree → resolvers → cross-layer.

**Tech Stack:** Node.js 18+, TypeScript 5.6, Vitest, TypeScript Compiler API (TSX), neo4j-driver 6.x.

**Conventions (apply to EVERY task):**
- ESM/NodeNext: relative imports use `.js`, cross-package use `@chastiefol/*` names.
- TDD: write the failing test, run to confirm it fails, implement, run to confirm pass, then the build gate, then commit.
- **Build gate (MANDATORY before every commit):** `npm run build` (full `tsc --build`) must EXIT 0. Vitest passing is NOT sufficient — the CLI ships compiled `dist/`.
- Commit identity: `git -c user.name="Maksim Bogunovic" -c user.email="bogunovicmaksim@gmail.com" commit -m "..."`
- Run one test: `npx vitest run <path>`. Full suite: `npm test`.
- Working branch: `full-vocabulary-emission` (already created, spec committed).

---

## File Structure

```
packages/core/src/
  types.ts                        # MODIFY: add UnresolvedRef.props doc for {imported, fromModule}; no type change needed (props already string|number|boolean)

packages/code-graph/src/
  extractors/
    tsx.ts                        # MODIFY: emit Hook nodes, RENDERS, EXPORTS, CALLS (with imported flag), STYLES_WITH
    csharp.ts                     # MODIFY: emit CALLS via injected-field member access
    html.ts                       # MODIFY: emit STYLES_WITH for class="..." usage
  symbol-table.ts                 # CREATE: indexed lookups built once from fragments
  resolvers/
    imports-exports.ts            # CREATE: resolveImportsExports (+ ExternalDependency + Module minting)
    calls.ts                      # CREATE: resolveCalls (precision rule + C# field dispatch)
    renders.ts                    # CREATE: resolveRenders
    hooks.ts                      # CREATE: resolveHooks (in-repo + library hooks)
    styles.ts                     # CREATE: resolveStyles
    backend.ts                    # CREATE: resolveDepends/resolveHandledBy/resolveExtendsImplements (extracted from resolve-local.ts)
    index.ts                      # CREATE: resolve(fragments, table) orchestrator
  structure.ts                    # CREATE: buildStructureTree (Project/Folder nodes + CONTAINS edges)
  resolve-local.ts                # DELETE (replaced by resolvers/*) — keep until indexer rewired
  indexer.ts                      # MODIFY: assemble() uses symbol table + structure + resolvers; dedupeByUid
  schema.ts                       # MODIFY: add Project.name + ExternalDependency.name indexes
  index.ts                        # MODIFY: barrel exports for new modules
  integration.neo4j.test.ts       # MODIFY: spot-check one new edge live

fixtures/sample-fullstack/
  OrderRow.tsx                    # CREATE: child component (RENDERS target)
  useOrders.ts                    # CREATE: custom hook + same-file helper (Hook, USES_HOOK, same-file CALLS)
  OrderList.tsx                   # MODIFY: import OrderRow/useOrders, className, react import
  orders.css                      # CREATE: .orders class (STYLES_WITH target)

skills/code-graph-skill/
  neo4j-schema.md                 # MODIFY: flip emitted-vs-declared to "emitted"
  SKILL.md                        # MODIFY: update Current coverage
  analyzers/README.md             # MODIFY: update edge coverage
  cypher-cookbook.md              # MODIFY: dead-code query now that CALLS exists
```

---

## Phase 1: Symbol table (foundation, no behavior change)

### Task 1.1: SymbolTable

**Files:**
- Create: `packages/code-graph/src/symbol-table.ts`
- Test: `packages/code-graph/src/symbol-table.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { buildSymbolTable } from "./symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const compUid = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const rowUid = uid("frontend", "Component", "OrderRow.tsx", "OrderRow");
const fnUid = uid("frontend", "Function", "util.ts", "helper");
const styleUid = uid("frontend", "StyleFile", "orders.css", "orders.css");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: compUid, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [{ type: "EXPORTS", fromUid: uid("frontend","File","OrderList.tsx","OrderList.tsx"), target: "OrderList" }],
  },
  {
    file: "OrderRow.tsx",
    nodes: [{ uid: rowUid, kind: "Component", layer: "frontend", name: "OrderRow", path: "OrderRow.tsx" }],
    edges: [], unresolved: [],
  },
  {
    file: "util.ts",
    nodes: [{ uid: fnUid, kind: "Function", layer: "frontend", name: "helper", path: "util.ts" }],
    edges: [], unresolved: [],
  },
  {
    file: "orders.css",
    nodes: [{ uid: styleUid, kind: "StyleFile", layer: "frontend", name: "orders.css", path: "orders.css",
             props: { classes: ["orders", "row"] } }],
    edges: [], unresolved: [],
  },
];

describe("SymbolTable", () => {
  const t = buildSymbolTable(frags);
  it("byName finds nodes by name", () => {
    expect(t.byName("OrderRow").map((n) => n.uid)).toContain(rowUid);
  });
  it("byFileAndName resolves a symbol in a specific file", () => {
    expect(t.byFileAndName("util.ts", "helper")?.uid).toBe(fnUid);
    expect(t.byFileAndName("util.ts", "missing")).toBeUndefined();
  });
  it("componentsByName filters to components", () => {
    expect(t.componentsByName("OrderRow").map((n) => n.uid)).toEqual([rowUid]);
    expect(t.componentsByName("helper")).toEqual([]);
  });
  it("functionsByName filters to functions", () => {
    expect(t.functionsByName("helper").map((n) => n.uid)).toEqual([fnUid]);
  });
  it("styleClassOwners finds StyleFiles defining a class", () => {
    expect(t.styleClassOwners("orders").map((n) => n.uid)).toContain(styleUid);
    expect(t.styleClassOwners("missing")).toEqual([]);
  });
  it("exportedFrom lists a file's exported symbol names", () => {
    expect(t.exportedFrom("OrderList.tsx")).toContain("OrderList");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/symbol-table.test.ts`
Expected: FAIL — cannot find module `./symbol-table.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/symbol-table.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/symbol-table.ts packages/code-graph/src/symbol-table.test.ts
git commit -m "feat(code-graph): SymbolTable with indexed lookups for resolution"
```

---

## Phase 2: Extractor emissions

### Task 2.1: TSX — emit Hook nodes, RENDERS, EXPORTS, CALLS, STYLES_WITH

**Files:**
- Modify: `packages/code-graph/src/extractors/tsx.ts`
- Modify: `packages/code-graph/src/extractors/tsx.test.ts`

- [ ] **Step 1: Add the failing tests** (append these `it` blocks inside the existing `describe("TsxProvider", ...)`, and add the SOURCE2 constant near the top of the file after the existing SOURCE):

```ts
const SOURCE2 = `
import { useState } from "react";
import OrderRow from "./OrderRow";
import { helper } from "./util";

export function useOrders() {
  const [n] = useState(0);
  return helper(n);
}

export default function OrderList() {
  const data = useOrders();
  return <div className="orders panel"><OrderRow /></div>;
}
`;

describe("TsxProvider new emissions", () => {
  const p = new TsxProvider();
  const frag = () => p.extract(file("OrderList.tsx"), SOURCE2);

  it("emits a Hook node for an in-repo custom hook (useOrders)", () => {
    const hook = frag().nodes.find((n) => n.kind === "Hook" && n.name === "useOrders");
    expect(hook).toBeTruthy();
  });
  it("emits EXPORTS refs for exported symbols", () => {
    const exp = frag().unresolved.filter((u) => u.type === "EXPORTS").map((u) => u.target);
    expect(exp).toContain("useOrders");
    expect(exp).toContain("OrderList");
  });
  it("emits a RENDERS ref from the component to a rendered child component", () => {
    const r = frag().unresolved.find((u) => u.type === "RENDERS" && u.target === "OrderRow");
    expect(r).toBeTruthy();
  });
  it("does NOT emit RENDERS for lowercase intrinsic tags", () => {
    const r = frag().unresolved.filter((u) => u.type === "RENDERS").map((u) => u.target);
    expect(r).not.toContain("div");
  });
  it("emits a CALLS ref to an imported function, tagged imported with fromModule", () => {
    const c = frag().unresolved.find((u) => u.type === "CALLS" && u.target === "helper");
    expect(c).toBeTruthy();
    expect(c?.props?.imported).toBe(true);
    expect(c?.props?.fromModule).toBe("./util");
  });
  it("emits STYLES_WITH refs for each className token", () => {
    const s = frag().unresolved.filter((u) => u.type === "STYLES_WITH").map((u) => u.target);
    expect(s).toContain("orders");
    expect(s).toContain("panel");
  });
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run packages/code-graph/src/extractors/tsx.test.ts`
Expected: FAIL — the new emissions don't exist yet (existing 6 tests still pass).

- [ ] **Step 3: Implement the new emissions in `tsx.ts`**

Replace the entire body of `extract` so it tracks imported names and emits the new refs. The full new `extract` method (and a small import-map helper) — replace lines from `extract(file...` to the end of the method:

```ts
  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const sf = ts.createSourceFile(file.relPath, contents, ts.ScriptTarget.Latest, true,
      file.ext.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

    const nodes: GraphNode[] = [];
    const unresolved: UnresolvedRef[] = [];

    const fileUid = uid(file.layer, "File", file.relPath, file.relPath);
    nodes.push({ uid: fileUid, kind: "File", layer: file.layer, name: file.relPath, path: file.relPath });

    // Map imported local name -> module specifier (for CALLS/RENDERS precision)
    const importedFrom = new Map<string, string>();
    sf.forEachChild((node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const mod = node.moduleSpecifier.text;
        const clause = node.importClause;
        if (clause?.name) importedFrom.set(clause.name.text, mod); // default import
        const named = clause?.namedBindings;
        if (named && ts.isNamedImports(named)) {
          for (const el of named.elements) importedFrom.set(el.name.text, mod);
        }
      }
    });

    const addHook = (name: string): string => {
      const u = uid(file.layer, "Hook", file.relPath, name);
      nodes.push({ uid: u, kind: "Hook", layer: file.layer, name, path: file.relPath });
      return u;
    };
    const addComponent = (name: string, isDefault: boolean, body: ts.Node): string | undefined => {
      if (!returnsJsx(body)) return undefined;
      const u = uid(file.layer, "Component", file.relPath, name);
      nodes.push({ uid: u, kind: "Component", layer: file.layer, name, path: file.relPath, props: { isDefault } });
      return u;
    };
    const addFunction = (name: string): string => {
      const u = uid(file.layer, "Function", file.relPath, name);
      nodes.push({ uid: u, kind: "Function", layer: file.layer, name, path: file.relPath });
      return u;
    };

    // Decide the node kind for a named function/arrow and create it; returns its uid.
    const declare = (name: string, isDefault: boolean, body: ts.Node): string => {
      if (HOOK_RE.test(name)) return addHook(name);
      return addComponent(name, isDefault, body) ?? addFunction(name);
    };

    const isExported = (node: ts.Node): boolean =>
      !!(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));

    const recordStyles = (jsx: ts.JsxAttributes, ownerUid: string) => {
      for (const attr of jsx.properties) {
        if (ts.isJsxAttribute(attr) && attr.name.getText(sf) === "className" &&
            attr.initializer && ts.isStringLiteral(attr.initializer)) {
          for (const cls of attr.initializer.text.split(/\s+/).filter(Boolean)) {
            unresolved.push({ type: "STYLES_WITH", fromUid: ownerUid, target: cls });
          }
        }
      }
    };

    const visit = (node: ts.Node, ownerUid: string) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        unresolved.push({ type: "IMPORTS", fromUid: fileUid, target: node.moduleSpecifier.text });
      }
      if (ts.isFunctionDeclaration(node) && node.name) {
        const name = node.name.text;
        const isDefault = !!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
        const newOwner = declare(name, isDefault, node);
        if (isExported(node) || isDefault) unresolved.push({ type: "EXPORTS", fromUid: fileUid, target: name });
        ts.forEachChild(node, (child) => visit(child, newOwner));
        return;
      }
      if (ts.isVariableStatement(node)) {
        const exported = isExported(node);
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.initializer &&
              (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
            const name = decl.name.text;
            const newOwner = declare(name, false, decl.initializer);
            if (exported) unresolved.push({ type: "EXPORTS", fromUid: fileUid, target: name });
            ts.forEachChild(decl.initializer, (child) => visit(child, newOwner));
            return;
          }
        }
      }
      // default export of an identifier: `export default Foo;`
      if (ts.isExportAssignment(node) && !node.isExportEquals && ts.isIdentifier(node.expression)) {
        unresolved.push({ type: "EXPORTS", fromUid: fileUid, target: node.expression.text });
      }
      // JSX usage -> RENDERS (component tags start uppercase) + className -> STYLES_WITH
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText(sf);
        if (/^[A-Z]/.test(tag)) unresolved.push({ type: "RENDERS", fromUid: ownerUid, target: tag });
        recordStyles(node.attributes, ownerUid);
      }
      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        if (ts.isIdentifier(expr)) {
          const name = expr.text;
          if (HOOK_RE.test(name)) {
            unresolved.push({ type: "USES_HOOK", fromUid: ownerUid, target: name });
          } else if (name !== "fetch") {
            // plain function call -> CALLS (tag whether it was imported)
            const mod = importedFrom.get(name);
            unresolved.push({ type: "CALLS", fromUid: ownerUid, target: name,
              props: mod ? { imported: true, fromModule: mod } : { imported: false } });
          }
        }
        const isFetch = ts.isIdentifier(expr) && expr.text === "fetch";
        const isAxios = ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === "axios";
        if (isFetch || isAxios) {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteral(arg)) {
            unresolved.push({ type: "REQUESTS_API", fromUid: ownerUid, target: arg.text,
              props: isAxios && ts.isPropertyAccessExpression(expr) ? { method: expr.name.text } : {} });
          }
        }
      }
      ts.forEachChild(node, (child) => visit(child, ownerUid));
    };
    visit(sf, fileUid);

    return { file: file.relPath, nodes, edges: [], unresolved };
  }
```

Note: `HOOK_RE` already exists at module scope. The `declare` helper means a `useX` definition becomes a `Hook` node (not Component/Function). Hook-call sites still emit `USES_HOOK` (the call expression branch), and `useX` calls are NOT also emitted as CALLS (the `HOOK_RE.test` branch returns before the CALLS branch).

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run packages/code-graph/src/extractors/tsx.test.ts`
Expected: PASS — existing 6 + new 6 = 12 tests. (The existing "detects the component node" test still passes: `OrderList` returns JSX and isn't a `useX` name. The existing hook-usage test still passes.)

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/extractors/tsx.ts packages/code-graph/src/extractors/tsx.test.ts
git commit -m "feat(code-graph): TSX emits Hook nodes, RENDERS, EXPORTS, CALLS, STYLES_WITH"
```

### Task 2.2: C# — emit CALLS via injected-field member access

**Files:**
- Modify: `packages/code-graph/src/extractors/csharp.ts`
- Modify: `packages/code-graph/src/extractors/csharp.test.ts`

- [ ] **Step 1: Add the failing test** (append inside the existing `describe("CSharpProvider", ...)`; reuse the existing `file` helper and `SOURCE` constant — `SOURCE` has `OrdersController` injecting `IOrderService _service` and calling `_service.Find(id)`):

```ts
  it("emits a CALLS ref from the controller to the injected service type via _field.Method()", () => {
    const frag = p.extract(file("OrdersController.cs"), SOURCE);
    const call = frag.unresolved.find((u) => u.type === "CALLS" && u.target === "IOrderService");
    expect(call).toBeTruthy();
    expect(call?.props?.method).toBe("Find");
  });
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/extractors/csharp.test.ts`
Expected: FAIL — no CALLS ref emitted yet (existing 6 tests still pass).

- [ ] **Step 3: Implement** — inside the Phase-2 class loop in `csharp.ts`, after the DEPENDS_ON constructor block, add field-type tracking and member-call detection scoped to the class body slice. Insert this block right AFTER the `if (ctor) { ... }` block and BEFORE the `if (isController) { ... }` block:

```ts
      // Map injected/private field name -> its type, for CALLS via member access.
      // Matches: `private readonly IOrderService _service;` and ctor-assigned fields.
      const fieldType = new Map<string, string>();
      const FIELD_RE = /(?:private|protected|public|internal)\s+(?:readonly\s+)?(?<type>[\w<>]+)\s+(?<field>_?\w+)\s*[;=]/g;
      let fmatch: RegExpExecArray | null;
      FIELD_RE.lastIndex = 0;
      while ((fmatch = FIELD_RE.exec(bodySlice)) !== null) {
        fieldType.set(fmatch.groups!.field, fmatch.groups!.type);
      }
      // Also map ctor parameter types so `_x = x;` assignments resolve to the param type.
      if (ctor) {
        for (const param of ctor[1].split(",").map((s) => s.trim()).filter(Boolean)) {
          const [ptype, pname] = param.split(/\s+/);
          if (ptype && pname) fieldType.set(pname, ptype);
        }
      }
      // Detect `_field.Method(` calls; link class -> field's type with the method name.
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
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/extractors/csharp.test.ts`
Expected: PASS — existing 6 + new 1 = 7 tests. (The constructor-assignment `_service = service;` also matches CALL_RE as `service.` only if followed by `(` — it is not, it's `= service;`, so no false call. `_service.Find(` matches and resolves via fieldType to `IOrderService`.)

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/extractors/csharp.ts packages/code-graph/src/extractors/csharp.test.ts
git commit -m "feat(code-graph): C# emits CALLS via injected-field member access"
```

### Task 2.3: HTML — emit STYLES_WITH for class usage in markup

**Files:**
- Modify: `packages/code-graph/src/extractors/html.ts`
- Modify: `packages/code-graph/src/extractors/registry.test.ts`

- [ ] **Step 1: Add the failing test** (append inside the existing `describe("provider registry", ...)` block in registry.test.ts):

```ts
  it("html extractor emits STYLES_WITH for class usage in markup", () => {
    const html = PROVIDERS.find((p) => p.name === "html")!;
    const frag = html.extract(mk(".html", "html"), `<div class="hero big"></div>`);
    const styles = frag.unresolved.filter((u) => u.type === "STYLES_WITH").map((u) => u.target);
    expect(styles).toContain("hero");
    expect(styles).toContain("big");
  });
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/extractors/registry.test.ts`
Expected: FAIL — class usage not emitted (existing 3 tests pass).

- [ ] **Step 3: Implement** — in `html.ts`, add a class-attribute regex and emit per-class STYLES_WITH. Add the regex constant near `SCRIPT_RE`/`LINK_RE` and the scan loop after the existing LINK_RE loop:

```ts
const CLASS_ATTR_RE = /\bclass=["']([^"']+)["']/gi;
```
and inside `extract`, after the LINK_RE `while` loop, before `return`:
```ts
    CLASS_ATTR_RE.lastIndex = 0;
    while ((m = CLASS_ATTR_RE.exec(contents))) {
      for (const cls of m[1].split(/\s+/).filter(Boolean)) {
        unresolved.push({ type: "STYLES_WITH", fromUid: u, target: cls });
      }
    }
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/extractors/registry.test.ts`
Expected: PASS (3 existing + 1 new = 4).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/extractors/html.ts packages/code-graph/src/extractors/registry.test.ts
git commit -m "feat(code-graph): HTML emits STYLES_WITH for class attribute usage"
```

---

## Phase 3: Per-edge resolvers

### Task 3.1: Backend resolvers (extract current behavior)

**Files:**
- Create: `packages/code-graph/src/resolvers/backend.ts`
- Test: `packages/code-graph/src/resolvers/backend.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolveBackend } from "./backend.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const epUid = uid("backend", "Endpoint", "OrdersController.cs", "GET api/orders");
const ctrlUid = uid("backend", "Controller", "OrdersController.cs", "OrdersController");
const svcUid = uid("backend", "Service", "OrderService.cs", "OrderService");

const frags: RawGraphFragment[] = [
  {
    file: "OrdersController.cs",
    nodes: [
      { uid: ctrlUid, kind: "Controller", layer: "backend", name: "OrdersController", path: "OrdersController.cs", props: { routePrefix: "api/orders" } },
      { uid: epUid, kind: "Endpoint", layer: "backend", name: "GET api/orders", path: "OrdersController.cs", props: { method: "GET", route: "api/orders", controller: "OrdersController" } },
    ],
    edges: [],
    unresolved: [
      { type: "HANDLED_BY", fromUid: epUid, target: "OrdersController" },
      { type: "DEPENDS_ON", fromUid: ctrlUid, target: "IOrderService" },
    ],
  },
  {
    file: "OrderService.cs",
    nodes: [{ uid: svcUid, kind: "Service", layer: "backend", name: "OrderService", path: "OrderService.cs" }],
    edges: [],
    unresolved: [{ type: "IMPLEMENTS", fromUid: svcUid, target: "IOrderService" }],
  },
];

describe("resolveBackend", () => {
  const table = buildSymbolTable(frags);
  const edges = resolveBackend(frags, table);
  it("resolves HANDLED_BY endpoint->controller", () => {
    expect(edges.some((e) => e.type === "HANDLED_BY" && e.fromUid === epUid && e.toUid === ctrlUid)).toBe(true);
  });
  it("resolves DEPENDS_ON to implementing service via interface", () => {
    expect(edges.some((e) => e.type === "DEPENDS_ON" && e.fromUid === ctrlUid && e.toUid === svcUid)).toBe(true);
  });
  it("writes IMPLEMENTS as a real edge to the interface-implementing node's... (interface has no node, so skipped)", () => {
    // IMPLEMENTS target is an interface name with no node; resolveBackend should not crash and emits no IMPLEMENTS edge here
    expect(edges.filter((e) => e.type === "IMPLEMENTS")).toEqual([]);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolvers/backend.test.ts`
Expected: FAIL — cannot find module `./backend.js`.

- [ ] **Step 3: Implement**

```ts
import type { RawGraphFragment, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolves HANDLED_BY, DEPENDS_ON, EXTENDS, IMPLEMENTS edges (backend structure). */
export function resolveBackend(fragments: RawGraphFragment[], table: SymbolTable): GraphEdge[] {
  // interface name -> implementing class uid (from IMPLEMENTS refs)
  const implementorByInterface = new Map<string, string>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "IMPLEMENTS") implementorByInterface.set(ref.target, ref.fromUid);
    }
  }

  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "DEPENDS_ON") {
        const toUid = implementorByInterface.get(ref.target) ?? table.byName(ref.target)[0]?.uid;
        if (toUid) edges.push({ type: "DEPENDS_ON", fromUid: ref.fromUid, toUid, props: ref.props });
      } else if (ref.type === "HANDLED_BY" || ref.type === "EXTENDS") {
        const toUid = table.byName(ref.target)[0]?.uid;
        if (toUid) edges.push({ type: ref.type, fromUid: ref.fromUid, toUid, props: ref.props });
      } else if (ref.type === "IMPLEMENTS") {
        // Only emit when the interface has a node in the graph (usually it doesn't; kept for completeness).
        const toUid = table.byName(ref.target)[0]?.uid;
        if (toUid) edges.push({ type: "IMPLEMENTS", fromUid: ref.fromUid, toUid, props: ref.props });
      }
    }
  }
  return edges;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/resolvers/backend.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/resolvers/backend.ts packages/code-graph/src/resolvers/backend.test.ts
git commit -m "feat(code-graph): backend resolver (HANDLED_BY/DEPENDS_ON/EXTENDS/IMPLEMENTS)"
```

### Task 3.2: resolveImportsExports (+ ExternalDependency + Module)

**Files:**
- Create: `packages/code-graph/src/resolvers/imports-exports.ts`
- Test: `packages/code-graph/src/resolvers/imports-exports.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolveImportsExports } from "./imports-exports.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const listFile = uid("frontend", "File", "OrderList.tsx", "OrderList.tsx");
const rowFile = uid("frontend", "File", "OrderRow.tsx", "OrderRow.tsx");
const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [
      { uid: listFile, kind: "File", layer: "frontend", name: "OrderList.tsx", path: "OrderList.tsx" },
      { uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" },
    ],
    edges: [],
    unresolved: [
      { type: "IMPORTS", fromUid: listFile, target: "react" },
      { type: "IMPORTS", fromUid: listFile, target: "./OrderRow" },
      { type: "EXPORTS", fromUid: listFile, target: "OrderList" },
    ],
  },
  {
    file: "OrderRow.tsx",
    nodes: [{ uid: rowFile, kind: "File", layer: "frontend", name: "OrderRow.tsx", path: "OrderRow.tsx" }],
    edges: [], unresolved: [],
  },
];

describe("resolveImportsExports", () => {
  const table = buildSymbolTable(frags);
  const { nodes, edges } = resolveImportsExports(frags, table);

  it("mints an ExternalDependency node for a bare specifier (react)", () => {
    const ext = nodes.find((n) => n.kind === "ExternalDependency" && n.name === "react");
    expect(ext).toBeTruthy();
  });
  it("resolves IMPORTS of a bare specifier to the ExternalDependency", () => {
    const ext = nodes.find((n) => n.kind === "ExternalDependency" && n.name === "react")!;
    expect(edges.some((e) => e.type === "IMPORTS" && e.fromUid === listFile && e.toUid === ext.uid)).toBe(true);
  });
  it("resolves a relative IMPORTS to the target repo File", () => {
    expect(edges.some((e) => e.type === "IMPORTS" && e.fromUid === listFile && e.toUid === rowFile)).toBe(true);
  });
  it("mints a Module node for a file with exports and emits EXPORTS edge to the symbol", () => {
    const mod = nodes.find((n) => n.kind === "Module" && n.path === "OrderList.tsx");
    expect(mod).toBeTruthy();
    expect(edges.some((e) => e.type === "EXPORTS" && e.toUid === comp)).toBe(true);
  });
  it("dedupes ExternalDependency nodes by name", () => {
    const exts = nodes.filter((n) => n.kind === "ExternalDependency" && n.name === "react");
    expect(exts.length).toBe(1);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolvers/imports-exports.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implement**

```ts
import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";
import { uid } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** True for relative specifiers (./x, ../x). Bare specifiers (react, @scope/pkg) are external. */
function isRelative(spec: string): boolean {
  return spec.startsWith(".") || spec.startsWith("/");
}

/** Normalize a relative import specifier against the importing file's path to a candidate repo path stem. */
function resolveRelative(fromFile: string, spec: string): string {
  const parts = fromFile.split("/").slice(0, -1); // dir of fromFile
  for (const seg of spec.split("/")) {
    if (seg === "." || seg === "") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/"); // no extension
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

  // Index repo files by their path stem (without extension) for relative-import resolution.
  const fileByStem = new Map<string, GraphNode>();
  for (const n of table.allNodes()) {
    if (n.kind === "File") {
      const stem = n.path.replace(/\.[^./]+$/, "");
      fileByStem.set(stem, n);
    }
  }

  for (const f of fragments) {
    const fileNode = f.nodes.find((n) => n.kind === "File");
    for (const ref of f.unresolved) {
      if (ref.type === "IMPORTS") {
        if (isRelative(ref.target)) {
          const stem = resolveRelative(f.file, ref.target);
          const target = fileByStem.get(stem);
          if (target) edges.push({ type: "IMPORTS", fromUid: ref.fromUid, toUid: target.uid });
          // unresolved relative imports (e.g. asset paths) are dropped
        } else {
          // bare specifier -> external dependency (use the package root, e.g. @scope/pkg or pkg)
          const pkg = ref.target.startsWith("@") ? ref.target.split("/").slice(0, 2).join("/") : ref.target.split("/")[0];
          const ext = ensureExternal(pkg);
          edges.push({ type: "IMPORTS", fromUid: ref.fromUid, toUid: ext.uid });
        }
      } else if (ref.type === "EXPORTS") {
        const symbol = table.byFileAndName(f.file, ref.target);
        if (symbol) edges.push({ type: "EXPORTS", fromUid: ref.fromUid, toUid: symbol.uid });
        // mint a Module node for this file (once)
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
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/resolvers/imports-exports.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/resolvers/imports-exports.ts packages/code-graph/src/resolvers/imports-exports.test.ts
git commit -m "feat(code-graph): resolveImportsExports (+ External/Module nodes)"
```

### Task 3.3: resolveCalls (precision rule + C# field dispatch)

**Files:**
- Create: `packages/code-graph/src/resolvers/calls.ts`
- Test: `packages/code-graph/src/resolvers/calls.test.ts`

- [ ] **Step 1: Write the failing test** (includes the precision regression: two `handle` functions, no import)

```ts
import { describe, it, expect } from "vitest";
import { resolveCalls } from "./calls.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const listFile = uid("frontend", "File", "OrderList.tsx", "OrderList.tsx");
const listComp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const helperFn = uid("frontend", "Function", "util.ts", "helper");

// same-file: a function `inner` defined and called in the same file
const sameFile = uid("frontend", "File", "a.ts", "a.ts");
const innerFn = uid("frontend", "Function", "a.ts", "inner");
const outerFn = uid("frontend", "Function", "a.ts", "outer");

// ambiguity: two `handle` in different files, no import linking them
const fileB = uid("frontend", "Function", "b.ts", "handle");
const fileCcaller = uid("frontend", "Function", "c.ts", "caller");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [
      { uid: listFile, kind: "File", layer: "frontend", name: "OrderList.tsx", path: "OrderList.tsx" },
      { uid: listComp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" },
    ],
    edges: [],
    unresolved: [{ type: "CALLS", fromUid: listComp, target: "helper", props: { imported: true, fromModule: "./util" } }],
  },
  {
    file: "util.ts",
    nodes: [{ uid: helperFn, kind: "Function", layer: "frontend", name: "helper", path: "util.ts" }],
    edges: [], unresolved: [{ type: "EXPORTS", fromUid: uid("frontend","File","util.ts","util.ts"), target: "helper" }],
  },
  {
    file: "a.ts",
    nodes: [
      { uid: sameFile, kind: "File", layer: "frontend", name: "a.ts", path: "a.ts" },
      { uid: outerFn, kind: "Function", layer: "frontend", name: "outer", path: "a.ts" },
      { uid: innerFn, kind: "Function", layer: "frontend", name: "inner", path: "a.ts" },
    ],
    edges: [],
    unresolved: [{ type: "CALLS", fromUid: outerFn, target: "inner", props: { imported: false } }],
  },
  {
    file: "b.ts",
    nodes: [{ uid: fileB, kind: "Function", layer: "frontend", name: "handle", path: "b.ts" }],
    edges: [], unresolved: [],
  },
  {
    file: "c.ts",
    nodes: [{ uid: fileCcaller, kind: "Function", layer: "frontend", name: "caller", path: "c.ts" }],
    edges: [],
    unresolved: [{ type: "CALLS", fromUid: fileCcaller, target: "handle", props: { imported: false } }],
  },
];

describe("resolveCalls", () => {
  const table = buildSymbolTable(frags);
  const { edges, skipped } = resolveCalls(frags, table);

  it("resolves an imported call to the exporting file's symbol", () => {
    expect(edges.some((e) => e.type === "CALLS" && e.fromUid === listComp && e.toUid === helperFn)).toBe(true);
  });
  it("resolves a same-file call", () => {
    expect(edges.some((e) => e.type === "CALLS" && e.fromUid === outerFn && e.toUid === innerFn)).toBe(true);
  });
  it("DROPS an ambiguous cross-file call with no import (precision)", () => {
    expect(edges.some((e) => e.type === "CALLS" && e.fromUid === fileCcaller)).toBe(false);
  });
  it("counts skipped/ambiguous calls", () => {
    expect(skipped).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolvers/calls.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implement**

```ts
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
 *  (c) C# field dispatch: target is a type name (the injected type) -> link to that type's node.
 * Anything ambiguous (cross-file name match without an import) is dropped and counted.
 */
export function resolveCalls(
  fragments: RawGraphFragment[],
  table: SymbolTable,
): { edges: GraphEdge[]; skipped: number } {
  // file stem -> File node, for resolving imported module specifiers to a file path
  const fileByStem = new Map<string, string>();
  for (const n of table.allNodes()) {
    if (n.kind === "File") fileByStem.set(n.path.replace(/\.[^./]+$/, ""), n.path);
  }

  const edges: GraphEdge[] = [];
  let skipped = 0;

  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "CALLS") continue;
      // C# field-dispatch: target is a type name -> resolve to that type's class/service node.
      // (C# CALLS carry a `method` prop and target a type, not a same-file function.)
      if (ref.props && "method" in ref.props && !("imported" in ref.props)) {
        const target = table.byName(ref.target)[0];
        if (target) edges.push({ type: "CALLS", fromUid: ref.fromUid, toUid: target.uid, props: ref.props });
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
      if (ref.props?.imported === true && typeof ref.props.fromModule === "string" &&
          (ref.props.fromModule.startsWith(".") )) {
        const stem = resolveRelative(f.file, ref.props.fromModule);
        const targetFile = fileByStem.get(stem);
        if (targetFile) {
          const sym = table.byFileAndName(targetFile, ref.target);
          if (sym) { edges.push({ type: "CALLS", fromUid: ref.fromUid, toUid: sym.uid, props: ref.props }); continue; }
        }
      }
      // ambiguous -> drop
      skipped++;
    }
  }
  return { edges, skipped };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/resolvers/calls.test.ts`
Expected: PASS (4 tests). The `handle` call from `c.ts` is dropped (not same-file, not imported) → `skipped >= 1`.

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/resolvers/calls.ts packages/code-graph/src/resolvers/calls.test.ts
git commit -m "feat(code-graph): resolveCalls with same-file + imported precision rule"
```

### Task 3.4: resolveRenders

**Files:**
- Create: `packages/code-graph/src/resolvers/renders.ts`
- Test: `packages/code-graph/src/resolvers/renders.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolveRenders } from "./renders.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const listComp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const rowComp = uid("frontend", "Component", "OrderRow.tsx", "OrderRow");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: listComp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [
      { type: "IMPORTS", fromUid: uid("frontend","File","OrderList.tsx","OrderList.tsx"), target: "./OrderRow" },
      { type: "RENDERS", fromUid: listComp, target: "OrderRow", props: {} },
    ],
  },
  {
    file: "OrderRow.tsx",
    nodes: [{ uid: rowComp, kind: "Component", layer: "frontend", name: "OrderRow", path: "OrderRow.tsx" }],
    edges: [], unresolved: [],
  },
];

describe("resolveRenders", () => {
  const table = buildSymbolTable(frags);
  const edges = resolveRenders(frags, table);
  it("resolves RENDERS to a component with a matching name", () => {
    expect(edges.some((e) => e.type === "RENDERS" && e.fromUid === listComp && e.toUid === rowComp)).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolvers/renders.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implement** (component names are globally unique enough that name-match is acceptable here; but prefer a single unambiguous match)

```ts
import type { RawGraphFragment, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolve RENDERS refs to a Component node by name. If the name is ambiguous (>1 component), drop it. */
export function resolveRenders(fragments: RawGraphFragment[], table: SymbolTable): GraphEdge[] {
  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "RENDERS") continue;
      const candidates = table.componentsByName(ref.target);
      if (candidates.length === 1) {
        edges.push({ type: "RENDERS", fromUid: ref.fromUid, toUid: candidates[0].uid, props: ref.props });
      }
      // 0 or >1 candidates -> drop (don't guess)
    }
  }
  return edges;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/resolvers/renders.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/resolvers/renders.ts packages/code-graph/src/resolvers/renders.test.ts
git commit -m "feat(code-graph): resolveRenders (component->component, unambiguous only)"
```

### Task 3.5: resolveHooks

**Files:**
- Create: `packages/code-graph/src/resolvers/hooks.ts`
- Test: `packages/code-graph/src/resolvers/hooks.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolveHooks } from "./hooks.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const customHook = uid("frontend", "Hook", "useOrders.ts", "useOrders");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [
      { type: "USES_HOOK", fromUid: comp, target: "useOrders" },
      { type: "USES_HOOK", fromUid: comp, target: "useState" },
    ],
  },
  {
    file: "useOrders.ts",
    nodes: [{ uid: customHook, kind: "Hook", layer: "frontend", name: "useOrders", path: "useOrders.ts" }],
    edges: [], unresolved: [],
  },
];

describe("resolveHooks", () => {
  const table = buildSymbolTable(frags);
  const { nodes, edges } = resolveHooks(frags, table);
  it("resolves USES_HOOK to an in-repo Hook node", () => {
    expect(edges.some((e) => e.type === "USES_HOOK" && e.fromUid === comp && e.toUid === customHook)).toBe(true);
  });
  it("mints a library Hook node (backed by external) for an unknown hook and links to it", () => {
    const libHook = nodes.find((n) => n.kind === "Hook" && n.name === "useState");
    expect(libHook).toBeTruthy();
    expect(edges.some((e) => e.type === "USES_HOOK" && e.toUid === libHook!.uid)).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolvers/hooks.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implement**

```ts
import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";
import { uid } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolve USES_HOOK to an in-repo Hook node, or mint a library Hook node for unknown hooks. */
export function resolveHooks(
  fragments: RawGraphFragment[],
  table: SymbolTable,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const libHookByName = new Map<string, GraphNode>();

  const ensureLibHook = (name: string): GraphNode => {
    let n = libHookByName.get(name);
    if (!n) {
      n = { uid: uid("shared", "Hook", `lib:${name}`, name), kind: "Hook", layer: "shared", name, path: `lib:${name}`,
            props: { library: true } };
      libHookByName.set(name, n);
      nodes.push(n);
    }
    return n;
  };

  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "USES_HOOK") continue;
      const inRepo = table.byName(ref.target).find((n) => n.kind === "Hook");
      const target = inRepo ?? ensureLibHook(ref.target);
      edges.push({ type: "USES_HOOK", fromUid: ref.fromUid, toUid: target.uid });
    }
  }
  return { nodes, edges };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/resolvers/hooks.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/resolvers/hooks.ts packages/code-graph/src/resolvers/hooks.test.ts
git commit -m "feat(code-graph): resolveHooks (in-repo + minted library Hook nodes)"
```

### Task 3.6: resolveStyles

**Files:**
- Create: `packages/code-graph/src/resolvers/styles.ts`
- Test: `packages/code-graph/src/resolvers/styles.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolveStyles } from "./styles.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const style = uid("frontend", "StyleFile", "orders.css", "orders.css");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [
      { type: "STYLES_WITH", fromUid: comp, target: "orders" },
      { type: "STYLES_WITH", fromUid: comp, target: "nonexistent" },
    ],
  },
  {
    file: "orders.css",
    nodes: [{ uid: style, kind: "StyleFile", layer: "frontend", name: "orders.css", path: "orders.css",
             props: { classes: ["orders", "row"] } }],
    edges: [], unresolved: [],
  },
];

describe("resolveStyles", () => {
  const table = buildSymbolTable(frags);
  const edges = resolveStyles(frags, table);
  it("resolves STYLES_WITH class to the StyleFile defining it", () => {
    expect(edges.some((e) => e.type === "STYLES_WITH" && e.fromUid === comp && e.toUid === style)).toBe(true);
  });
  it("drops a class no StyleFile defines", () => {
    const targets = edges.map((e) => e.toUid);
    // only one edge (orders); nonexistent dropped
    expect(edges.filter((e) => e.type === "STYLES_WITH").length).toBe(1);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolvers/styles.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implement**

```ts
import type { RawGraphFragment, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";

/** Resolve STYLES_WITH class targets to the StyleFile(s) defining that class. */
export function resolveStyles(fragments: RawGraphFragment[], table: SymbolTable): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "STYLES_WITH") continue;
      for (const owner of table.styleClassOwners(ref.target)) {
        const key = `${ref.fromUid}->${owner.uid}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ type: "STYLES_WITH", fromUid: ref.fromUid, toUid: owner.uid, props: { class: ref.target } });
      }
    }
  }
  return edges;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/resolvers/styles.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/resolvers/styles.ts packages/code-graph/src/resolvers/styles.test.ts
git commit -m "feat(code-graph): resolveStyles (class usage -> StyleFile)"
```

### Task 3.7: resolve() orchestrator

**Files:**
- Create: `packages/code-graph/src/resolvers/index.ts`
- Test: `packages/code-graph/src/resolvers/index.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolve } from "./index.js";
import { buildSymbolTable } from "../symbol-table.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const comp = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const hook = uid("frontend", "Hook", "useOrders.ts", "useOrders");

const frags: RawGraphFragment[] = [
  {
    file: "OrderList.tsx",
    nodes: [{ uid: comp, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
    edges: [],
    unresolved: [{ type: "USES_HOOK", fromUid: comp, target: "useOrders" }],
  },
  {
    file: "useOrders.ts",
    nodes: [{ uid: hook, kind: "Hook", layer: "frontend", name: "useOrders", path: "useOrders.ts" }],
    edges: [], unresolved: [],
  },
];

describe("resolve orchestrator", () => {
  it("runs all resolvers and returns combined nodes+edges+skipped", () => {
    const table = buildSymbolTable(frags);
    const out = resolve(frags, table);
    expect(out.edges.some((e) => e.type === "USES_HOOK" && e.toUid === hook)).toBe(true);
    expect(Array.isArray(out.nodes)).toBe(true);
    expect(typeof out.skipped).toBe("number");
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolvers/index.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implement**

```ts
import type { RawGraphFragment, GraphNode, GraphEdge } from "@chastiefol/core";
import type { SymbolTable } from "../symbol-table.js";
import { resolveBackend } from "./backend.js";
import { resolveImportsExports } from "./imports-exports.js";
import { resolveCalls } from "./calls.js";
import { resolveRenders } from "./renders.js";
import { resolveHooks } from "./hooks.js";
import { resolveStyles } from "./styles.js";

export function resolve(
  fragments: RawGraphFragment[],
  table: SymbolTable,
): { nodes: GraphNode[]; edges: GraphEdge[]; skipped: number } {
  const ie = resolveImportsExports(fragments, table);
  const calls = resolveCalls(fragments, table);
  const hooks = resolveHooks(fragments, table);

  const nodes: GraphNode[] = [...ie.nodes, ...hooks.nodes];
  const edges: GraphEdge[] = [
    ...resolveBackend(fragments, table),
    ...ie.edges,
    ...calls.edges,
    ...resolveRenders(fragments, table),
    ...hooks.edges,
    ...resolveStyles(fragments, table),
  ];
  return { nodes, edges, skipped: calls.skipped };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/resolvers/index.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/resolvers/index.ts packages/code-graph/src/resolvers/index.test.ts
git commit -m "feat(code-graph): resolve() orchestrator running all per-edge resolvers"
```

---

## Phase 4: Structure tree + indexer wiring

### Task 4.1: buildStructureTree

**Files:**
- Create: `packages/code-graph/src/structure.ts`
- Test: `packages/code-graph/src/structure.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { buildStructureTree } from "./structure.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const fileUid = uid("frontend", "File", "src/OrderList.tsx", "src/OrderList.tsx");
const compUid = uid("frontend", "Component", "src/OrderList.tsx", "OrderList");

const frags: RawGraphFragment[] = [
  {
    file: "src/OrderList.tsx",
    nodes: [
      { uid: fileUid, kind: "File", layer: "frontend", name: "src/OrderList.tsx", path: "src/OrderList.tsx" },
      { uid: compUid, kind: "Component", layer: "frontend", name: "OrderList", path: "src/OrderList.tsx" },
    ],
    edges: [], unresolved: [],
  },
];

describe("buildStructureTree", () => {
  const { nodes, edges } = buildStructureTree("/repo", frags, ["typescript"]);
  it("creates a single Project node", () => {
    expect(nodes.filter((n) => n.kind === "Project").length).toBe(1);
  });
  it("creates a Folder node for src/", () => {
    expect(nodes.some((n) => n.kind === "Folder" && n.path === "src")).toBe(true);
  });
  it("emits CONTAINS Project->Folder, Folder->File, File->symbol", () => {
    const proj = nodes.find((n) => n.kind === "Project")!;
    const folder = nodes.find((n) => n.kind === "Folder" && n.path === "src")!;
    expect(edges.some((e) => e.type === "CONTAINS" && e.fromUid === proj.uid && e.toUid === folder.uid)).toBe(true);
    expect(edges.some((e) => e.type === "CONTAINS" && e.fromUid === folder.uid && e.toUid === fileUid)).toBe(true);
    expect(edges.some((e) => e.type === "CONTAINS" && e.fromUid === fileUid && e.toUid === compUid)).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/structure.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implement**

```ts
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

  const contains = (fromUid: string, toUid: string) => {
    edges.push({ type: "CONTAINS", fromUid, toUid });
  };

  for (const f of fragments) {
    const fileNode = f.nodes.find((n) => n.kind === "File");
    if (!fileNode) continue;
    const parts = f.file.split("/");
    const dirParts = parts.slice(0, -1);

    // Build folder chain and CONTAINS links Project->folder->...->folder
    let parentUid = project.uid;
    let acc = "";
    for (const seg of dirParts) {
      acc = acc ? `${acc}/${seg}` : seg;
      const folder = ensureFolder(acc);
      // link parent (project or previous folder) -> this folder, deduped via Set below
      contains(parentUid, folder.uid);
      parentUid = folder.uid;
    }
    // parent (project if no folders, else deepest folder) -> File
    contains(parentUid, fileNode.uid);

    // File -> each non-File symbol in the fragment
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
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/structure.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/structure.ts packages/code-graph/src/structure.test.ts
git commit -m "feat(code-graph): buildStructureTree (Project/Folder nodes + CONTAINS)"
```

### Task 4.2: Rewire the indexer + delete resolve-local.ts

**Files:**
- Modify: `packages/code-graph/src/indexer.ts`
- Modify: `packages/code-graph/src/index.ts` (barrel)
- Delete: `packages/code-graph/src/resolve-local.ts` and `packages/code-graph/src/resolve-local.test.ts`
- Modify: `packages/code-graph/src/indexer.test.ts`

- [ ] **Step 1: Update the indexer integration test** — replace the body of the existing `indexer.test.ts` chain test's `setup()` and assertions to use the expanded fixture inline and assert new nodes/edges. Replace the WHOLE file with:

```ts
import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildGraph } from "./indexer.js";
import type { GraphNode, GraphEdge } from "@chastiefol/core";

class FakeStore {
  nodes: GraphNode[] = []; edges: GraphEdge[] = [];
  async initSchema() {}
  async upsertNode(n: GraphNode) { this.nodes.push(n); }
  async upsertEdge(e: GraphEdge) { this.edges.push(e); }
  async batchInsert(n: GraphNode[], e: GraphEdge[]) { this.nodes.push(...n); this.edges.push(...e); }
  async clearGraph() { this.nodes = []; this.edges = []; }
  async incrementalUpdate() {}
  async runQuery() { return []; }
  async close() {}
}

let root: string;
function setup() {
  root = mkdtempSync(join(tmpdir(), "idx-"));
  writeFileSync(join(root, "OrderRow.tsx"),
    `export default function OrderRow(){ return <li className="row"/>; }`);
  writeFileSync(join(root, "useOrders.ts"),
    `function fmt(x){ return x; }\nexport function useOrders(){ return fmt(1); }`);
  writeFileSync(join(root, "OrderList.tsx"),
    `import { useState } from "react";\nimport OrderRow from "./OrderRow";\nimport { useOrders } from "./useOrders";\n` +
    `export default function OrderList(){ const d = useOrders(); useState(0); fetch("/api/orders/1"); return <div className="orders"><OrderRow/></div>; }`);
  writeFileSync(join(root, "orders.css"), `.orders { color: red; } .row { padding: 1px; }`);
  writeFileSync(join(root, "OrdersController.cs"),
    `[ApiController][Route("api/orders")] public class OrdersController : ControllerBase { private readonly IOrderService _service; public OrdersController(IOrderService service){_service=service;} [HttpGet("{id}")] public IActionResult Get(int id)=>Ok(_service.Find(id)); }`);
  writeFileSync(join(root, "OrderService.cs"),
    `public class OrderService : IOrderService { public object Find(int id)=>new{id}; }`);
}

describe("buildGraph full vocabulary", () => {
  it("produces all node kinds and the full edge set", async () => {
    setup();
    const store = new FakeStore();
    try {
      await buildGraph(root, store as any);
      const kinds = new Set(store.nodes.map((n) => n.kind));
      const types = new Set(store.edges.map((e) => e.type));
      // node kinds
      for (const k of ["Project","Folder","File","Component","Hook","Function","Controller","Service","Endpoint","StyleFile","Module","ExternalDependency"]) {
        expect(kinds.has(k as any), `missing node kind ${k}`).toBe(true);
      }
      // edges
      for (const t of ["CONTAINS","REQUESTS_API","HANDLED_BY","DEPENDS_ON","CALLS","RENDERS","USES_HOOK","STYLES_WITH","EXPORTS","IMPORTS"]) {
        expect(types.has(t as any), `missing edge ${t}`).toBe(true);
      }
      // the original cross-layer chain still holds
      const comp = store.nodes.find((n) => n.kind === "Component" && n.name === "OrderList")!;
      const ep = store.nodes.find((n) => n.kind === "Endpoint")!;
      expect(store.edges.some((e) => e.type === "REQUESTS_API" && e.fromUid === comp.uid && e.toUid === ep.uid)).toBe(true);
      // RENDERS OrderList -> OrderRow
      const row = store.nodes.find((n) => n.kind === "Component" && n.name === "OrderRow")!;
      expect(store.edges.some((e) => e.type === "RENDERS" && e.fromUid === comp.uid && e.toUid === row.uid)).toBe(true);
      // CALLS OrderList -> useOrders (imported); useOrders -> fmt (same-file)
      const useOrders = store.nodes.find((n) => n.kind === "Hook" && n.name === "useOrders")!;
      expect(store.edges.some((e) => e.type === "CALLS" && e.fromUid === comp.uid && e.toUid === useOrders.uid)).toBe(true);
      const fmt = store.nodes.find((n) => n.kind === "Function" && n.name === "fmt")!;
      expect(store.edges.some((e) => e.type === "CALLS" && e.toUid === fmt.uid)).toBe(true);
      // STYLES_WITH -> orders.css
      const css = store.nodes.find((n) => n.kind === "StyleFile")!;
      expect(store.edges.some((e) => e.type === "STYLES_WITH" && e.toUid === css.uid)).toBe(true);
      // C# CALLS controller -> service
      const ctrl = store.nodes.find((n) => n.kind === "Controller")!;
      const svc = store.nodes.find((n) => n.kind === "Service")!;
      expect(store.edges.some((e) => e.type === "CALLS" && e.fromUid === ctrl.uid && e.toUid === svc.uid)).toBe(true);
      // no duplicate node uids
      const uids = store.nodes.map((n) => n.uid);
      expect(uids.length).toBe(new Set(uids).size);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/indexer.test.ts`
Expected: FAIL — the indexer doesn't build the structure tree / new resolvers yet (and `useOrders` as a Hook requires the TSX change from Task 2.1, which is committed).

- [ ] **Step 3: Rewire `indexer.ts`**

```ts
import { readFileSync } from "node:fs";
import type { GraphStore, RawGraphFragment, GraphNode, GraphEdge } from "@chastiefol/core";
import { scan } from "./scanner.js";
import { buildSnapshot } from "@chastiefol/runtime";
import { pickProvider } from "./extractors/registry.js";
import { buildSymbolTable } from "./symbol-table.js";
import { buildStructureTree } from "./structure.js";
import { resolve } from "./resolvers/index.js";
import { resolveCrossLayer } from "./resolver.js";

export function extractAll(root: string): RawGraphFragment[] {
  const fragments: RawGraphFragment[] = [];
  for (const file of scan(root)) {
    const provider = pickProvider(file);
    if (!provider) continue;
    const contents = readFileSync(file.path, "utf8");
    fragments.push(provider.extract(file, contents));
  }
  return fragments;
}

function dedupeByUid(nodes: GraphNode[]): GraphNode[] {
  const seen = new Map<string, GraphNode>();
  for (const n of nodes) if (!seen.has(n.uid)) seen.set(n.uid, n);
  return [...seen.values()];
}

export function assemble(root: string, fragments: RawGraphFragment[]): { nodes: GraphNode[]; edges: GraphEdge[]; skipped: number } {
  const table = buildSymbolTable(fragments);
  const stacks = buildSnapshot(root).stacks;
  const tree = buildStructureTree(root, fragments, stacks);
  const res = resolve(fragments, table);
  const cross = resolveCrossLayer(fragments);

  const nodes = dedupeByUid([...fragments.flatMap((f) => f.nodes), ...tree.nodes, ...res.nodes]);
  const edges: GraphEdge[] = [...fragments.flatMap((f) => f.edges), ...tree.edges, ...res.edges, ...cross];
  return { nodes, edges, skipped: res.skipped };
}

export async function buildGraph(root: string, store: GraphStore): Promise<{ nodeCount: number; edgeCount: number; skipped: number }> {
  await store.initSchema();
  await store.clearGraph();
  const fragments = extractAll(root);
  const { nodes, edges, skipped } = assemble(root, fragments);
  await store.batchInsert(nodes, edges);
  return { nodeCount: nodes.length, edgeCount: edges.length, skipped };
}
```

NOTE: `assemble` signature changed from `assemble(fragments)` to `assemble(root, fragments)`. Update the CLI `watch` command in the next task to match (it calls `assemble`). Check the barrel and CLI.

- [ ] **Step 4: Update the barrel `index.ts`** — replace the `export * from "./resolve-local.js";` line. New barrel:

```ts
export * from "./scanner.js";
export * from "./resolver.js";
export * from "./symbol-table.js";
export * from "./structure.js";
export * from "./resolvers/index.js";
export * from "./schema.js";
export * from "./neo4j-client.js";
export * from "./graph-builder.js";
export * from "./indexer.js";
export * from "./config.js";
export * from "./extractors/registry.js";
export * from "./tools/index.js";
```

- [ ] **Step 5: Delete the obsolete resolver**

```bash
git rm packages/code-graph/src/resolve-local.ts packages/code-graph/src/resolve-local.test.ts
```

- [ ] **Step 6: Fix the CLI `watch` call to `assemble`** — in `packages/cli/src/code-graph-cli.ts`, the `watch` action calls `assemble(root)` (it imported extractAll/assemble). Update it to pass fragments: change the rebuild body to:
```ts
        const fragments = extractAll(root);
        const { nodes, edges } = assemble(root, fragments);
```
(If the current watch already calls `extractAll(root)` then `assemble(fragments)`, just add `root,` as the first arg: `assemble(root, fragments)`.)

- [ ] **Step 7: Run the indexer test + full suite**

Run: `npx vitest run packages/code-graph/src/indexer.test.ts`
Expected: PASS (1 test, all node kinds + edges present).
Run: `npm test`
Expected: all pass except the live integration (skipped). Note: `analyzeRepository`/tools tests still pass (unchanged).

- [ ] **Step 8: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/indexer.ts packages/code-graph/src/index.ts packages/code-graph/src/indexer.test.ts packages/cli/src/code-graph-cli.ts
git commit -m "feat(code-graph): rewire indexer to symbol-table + structure + resolvers; drop resolve-local"
```

---

## Phase 5: Fixture, schema indexes, docs

### Task 5.1: Expand the committed fixture repo

**Files:**
- Create: `fixtures/sample-fullstack/OrderRow.tsx`
- Create: `fixtures/sample-fullstack/useOrders.ts`
- Create: `fixtures/sample-fullstack/orders.css`
- Modify: `fixtures/sample-fullstack/OrderList.tsx`

- [ ] **Step 1: Create `fixtures/sample-fullstack/OrderRow.tsx`**

```tsx
export default function OrderRow() {
  return <li className="row" />;
}
```

- [ ] **Step 2: Create `fixtures/sample-fullstack/useOrders.ts`**

```ts
function fmt(x: number): number {
  return x;
}
export function useOrders(): number {
  return fmt(1);
}
```

- [ ] **Step 3: Create `fixtures/sample-fullstack/orders.css`**

```css
.orders { color: red; }
.row { padding: 1px; }
```

- [ ] **Step 4: Overwrite `fixtures/sample-fullstack/OrderList.tsx`**

```tsx
import { useState, useEffect } from "react";
import OrderRow from "./OrderRow";
import { useOrders } from "./useOrders";

export default function OrderList() {
  const [orders, setOrders] = useState([]);
  const count = useOrders();
  useEffect(() => { fetch("/api/orders/123").then(r => r.json()).then(setOrders); }, []);
  return <div className="orders">{count}<OrderRow /></div>;
}
```

- [ ] **Step 5: Verify the build is unaffected (fixtures are outside src/) and commit**

Run: `npm run build` → EXIT 0. Run: `npm test` → all pass / 1 skipped.
```bash
git add fixtures/sample-fullstack
git commit -m "test(code-graph): expand fixture (child component, custom hook, css, imports)"
```

### Task 5.2: Schema indexes for new node kinds

**Files:**
- Modify: `packages/code-graph/src/schema.ts`
- Modify: `packages/code-graph/src/schema.test.ts`

- [ ] **Step 1: Add the failing test** (append inside the existing `describe("schema", ...)`):

```ts
  it("includes indexes for Project.name and ExternalDependency.name", () => {
    expect(SCHEMA_STATEMENTS.some((s) => /Project/.test(s) && /name/.test(s))).toBe(true);
    expect(SCHEMA_STATEMENTS.some((s) => /ExternalDependency/.test(s) && /name/.test(s))).toBe(true);
  });
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/code-graph/src/schema.test.ts`
Expected: FAIL — those statements don't exist.

- [ ] **Step 3: Implement** — add two entries to `SCHEMA_STATEMENTS`:

```ts
  "CREATE INDEX project_name IF NOT EXISTS FOR (p:Project) ON (p.name)",
  "CREATE INDEX extdep_name IF NOT EXISTS FOR (d:ExternalDependency) ON (d.name)",
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run packages/code-graph/src/schema.test.ts`
Expected: PASS (existing + 1 new).

- [ ] **Step 5: Build gate + commit**

Run: `npm run build` → EXIT 0.
```bash
git add packages/code-graph/src/schema.ts packages/code-graph/src/schema.test.ts
git commit -m "feat(code-graph): indexes for Project.name and ExternalDependency.name"
```

### Task 5.3: Reconcile docs (emitted, not declared)

**Files:**
- Modify: `skills/code-graph-skill/neo4j-schema.md`
- Modify: `skills/code-graph-skill/SKILL.md`
- Modify: `skills/code-graph-skill/analyzers/README.md`
- Modify: `skills/code-graph-skill/cypher-cookbook.md`

- [ ] **Step 1: Update `neo4j-schema.md`** — in the "Emitted vs. declared" section, move CONTAINS, CALLS, RENDERS, USES_HOOK, STYLES_WITH, EXPORTS, IMPORTS into the "emitted" column, and move Project, Folder, Hook, Module, ExternalDependency into the "instantiated node kinds" list. Add the precision caveats: "CALLS resolves to same-file definitions and imported names (via relative-import resolution) or, for C#, the injected dependency type; ambiguous cross-file name matches are dropped. RENDERS resolves only when exactly one component matches the name. STYLES_WITH links class usage to the StyleFile defining that class. IMPORTS of bare specifiers link to an ExternalDependency node." State that EXTENDS/IMPLEMENTS: EXTENDS is emitted; IMPLEMENTS is used to resolve DEPENDS_ON and only emitted as an edge when the interface itself is a node (rare).

- [ ] **Step 2: Update `SKILL.md`** — replace the "Current coverage" section to say the full edge set is now emitted (list them) with the same precision caveats, and that `watch` is a debounced full refresh.

- [ ] **Step 3: Update `analyzers/README.md`** — update the "Emitted edge coverage" section: TSX now emits Hook/RENDERS/EXPORTS/CALLS/STYLES_WITH; C# emits CALLS via injected fields; HTML emits STYLES_WITH for class usage. Keep the structural-limitations notes.

- [ ] **Step 4: Update `cypher-cookbook.md`** — the dead-code query is now meaningful with real CALLS edges; keep the query and add a note that it now reflects real call edges. Optionally add a "render tree" example: `MATCH p=(c:Component)-[:RENDERS*1..]->(d:Component) RETURN [n IN nodes(p) | n.name]`.

- [ ] **Step 5: Commit** (docs only; run `npm test` once to confirm nothing broke)

Run: `npm test` → all pass / 1 skipped.
```bash
git add skills/code-graph-skill
git commit -m "docs(code-graph-skill): reconcile schema/skill/analyzer docs with full emission"
```

### Task 5.4: Extend the live integration test (spot-check a new edge)

**Files:**
- Modify: `packages/code-graph/src/integration.neo4j.test.ts`

- [ ] **Step 1: Add an assertion** inside the existing live test, after the chain assertions (the fixture now has OrderRow/useOrders/orders.css), querying a new edge. Add:

```ts
      // spot-check a new edge type is present in the live graph
      const renders = await store.runQuery(
        `MATCH (:Component {name:'OrderList'})-[:RENDERS]->(c:Component) RETURN c.name AS name`);
      expect(renders.some((r) => r.name === "OrderRow")).toBe(true);
```

- [ ] **Step 2: Verify skip path** (no DB) and commit

Run: `npx vitest run packages/code-graph/src/integration.neo4j.test.ts`
Expected: SKIPPED (no NEO4J env).
```bash
git add packages/code-graph/src/integration.neo4j.test.ts
git commit -m "test(code-graph): live integration spot-checks RENDERS edge"
```

---

## Phase 6: Final verification

### Task 6.1: Full build + test + live verification

- [ ] **Step 1: Clean build**

Run: `npm run build`
Expected: EXIT 0.

- [ ] **Step 2: Full test suite (no DB)**

Run: `npm test`
Expected: all pass, 1 skipped (live integration). Note the new total count.

- [ ] **Step 3: Live verification (if Docker available)**

```bash
docker compose up -d
# wait for neo4j to be ready (~30-50s), then:
NEO4J_URI=bolt://localhost:7687 NEO4J_PASSWORD=testpassword npm test
# and a manual CLI smoke:
NEO4J_PASSWORD=testpassword node packages/cli/dist/code-graph-cli.js index fixtures/sample-fullstack
NEO4J_PASSWORD=testpassword node packages/cli/dist/code-graph-cli.js query fixtures/sample-fullstack --tool analyzeRepository
docker compose down
```
Expected: live integration passes; `analyzeRepository` now shows Project/Folder/Hook/Module/ExternalDependency in the counts.

- [ ] **Step 4: Final commit (if any doc/count tweaks needed) and push**

```bash
git push -u origin full-vocabulary-emission
```

---

## Self-Review

**1. Spec coverage**

| Spec section | Task |
| --- | --- |
| §1.1 TSX emissions (Hook, RENDERS, EXPORTS, CALLS, STYLES_WITH) | 2.1 |
| §1.2 C# CALLS via injected fields | 2.2 |
| §1.3 HTML STYLES_WITH class usage | 2.3 |
| §2.1 SymbolTable | 1.1 |
| §2.2 per-edge resolvers (imports/exports, calls, renders, hooks, styles, backend) | 3.1–3.6 |
| §2.3 ExternalDependency + Module minting | 3.2 |
| §2.4 resolve() orchestrator | 3.7 |
| §3.1 buildStructureTree (Project/Folder/CONTAINS) | 4.1 |
| §3.2 indexer wiring + dedupeByUid | 4.2 |
| §3.3 schema indexes + tool impact | 5.2 (indexes); tools traverse new edges automatically (no query change needed — they already use CALLS/RENDERS/USES_HOOK type lists) |
| §4.1 expanded fixture | 5.1 |
| §4.2 tests (per-resolver + indexer + precision regression) | 1.1, 3.1–3.7, 4.2 (precision regression in 3.3) |
| §4.3 docs reconciliation | 5.3 |
| §4.4 build gate | every task |
| live integration spot-check | 5.4 |

No gaps. (Note: §3.3 says tools "now traverse real CALLS/RENDERS/USES_HOOK" — the existing tool Cypher already lists these relationship types in its alternations, so no query change is required; they simply start returning data once the edges exist. Verified against `tools/index.ts` getDependencies/getCallers/getImpactAnalysis which already include CALLS/RENDERS/USES_HOOK/REQUESTS_API in their patterns.)

**2. Placeholder scan** — every code step has complete code; commands have expected output. No TBD/handle-edge-cases placeholders.

**3. Type consistency** — verified across tasks:
- `buildSymbolTable(fragments): SymbolTable` (1.1) — consumed by every resolver (3.x) and the indexer (4.2).
- `SymbolTable` methods (`byName/byFileAndName/componentsByName/functionsByName/styleClassOwners/exportedFrom/allNodes`) — defined 1.1, used consistently.
- Resolver return shapes: `resolveBackend → GraphEdge[]`; `resolveImportsExports → {nodes,edges}`; `resolveCalls → {edges,skipped}`; `resolveRenders → GraphEdge[]`; `resolveHooks → {nodes,edges}`; `resolveStyles → GraphEdge[]`; `resolve → {nodes,edges,skipped}` (3.7) — orchestrator matches each.
- `assemble(root, fragments)` (4.2) — the new signature; CLI watch updated in the same task (4.2 step 6).
- `buildStructureTree(root, fragments, stacks)` (4.1) — called with `buildSnapshot(root).stacks` in 4.2.
- `UnresolvedRef.props` carries `{imported, fromModule}` (string|boolean) — within the existing `Record<string, string|number|boolean>` type; no core change needed.

All consistent. Plan ready.
