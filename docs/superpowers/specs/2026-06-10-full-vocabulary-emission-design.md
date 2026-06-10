# Full Vocabulary Emission — Design Spec

**Date:** 2026-06-10
**Status:** Approved (brainstorming) — pending user spec review
**Builds on:** `2026-06-09-fullstack-codebase-intelligence-design.md` (the shipped core)

---

## 0. Summary

The shipped code-graph emits only a subset of its declared vocabulary: edges
`REQUESTS_API, HANDLED_BY, DEPENDS_ON, EXTENDS` and node kinds
`File, Component, Function, Class, Controller, Service, Endpoint, Template, StyleFile`.

This feature realizes the **full** vocabulary so the graph is production-complete:

- **New edges emitted/resolved:** `CONTAINS`, `CALLS`, `RENDERS`, `USES_HOOK`, `STYLES_WITH`,
  `EXPORTS`, and `IMPORTS` (resolved to repo files/modules or external deps).
- **New node kinds instantiated:** `Project`, `Folder`, `Hook`, `Module`, `ExternalDependency`.
- **`IMPLEMENTS`** is also written as a real edge (currently used only internally).

Guiding principle (unchanged): **correctness over recall — never guess.** Every emitted
edge traces to a concrete, resolvable target; ambiguous matches are dropped and counted,
never guessed.

### Decisions locked during brainstorming

| Question | Decision |
| --- | --- |
| CALLS precision (TS/JS) | Same-file + imported-name resolution; drop ambiguous cross-file matches |
| C# CALLS | Member-access via injected fields (rides the DI graph) |
| CONTAINS tree | Built centrally in the indexer from the snapshot (extractors stay language-focused) |
| Node/edge set | ALL of: Hook+USES_HOOK, RENDERS, EXPORTS+Module+ExternalDependency, STYLES_WITH |
| Resolver design | Symbol table built once + focused per-edge resolver functions (refactor the monolith) |
| Verification | Expand fixture + assert every node/edge against the fake store (no DB); unit test per resolver |

---

## 1. New extractor outputs

Extractors emit nodes + unresolved refs; resolution is central.

### 1.1 TSX (`tsx.ts`)
- **Hook nodes:** for each in-repo hook definition (`function useX` / `const useX = ...`
  matching `/^use[A-Z]/`), emit a `Hook` node.
- **USES_HOOK:** keep emitting refs (already does), now resolvable.
- **RENDERS:** walk JSX element usage (`<OrderRow/>`, `<OrderRow>`); emit `RENDERS` ref
  `{ from: enclosing component uid, target: "OrderRow" }`. Skip lowercase/intrinsic tags
  (`div`, `span`).
- **EXPORTS:** for each exported named symbol (incl. `export default`), emit `EXPORTS` ref
  `{ from: fileUid, target: name }`.
- **CALLS:** for each call to a plain identifier that resolves to a function (not a hook,
  not `fetch`/`axios`), emit a `CALLS` ref `{ from: enclosing function/component uid,
  target: name, props: { imported: boolean, fromModule?: specifier } }`. The `imported`
  flag + `fromModule` let the resolver apply the precision rule.
- **STYLES_WITH:** for `className="a b"` string literals, emit one `STYLES_WITH` ref per
  class `{ from: component uid, target: className }`.

### 1.2 C# (`csharp.ts`)
- **CALLS via injected fields:** detect `_field.Method(...)` member-access calls. Using the
  constructor-injection map already built for `DEPENDS_ON`, emit a `CALLS` ref from the
  enclosing class to the injected dependency's type, `props: { method }`. Precise because
  it rides the DI graph.

### 1.3 HTML (`html.ts`)
- Already emits `STYLES_WITH` for `<link href>`. Add class usage in markup
  (`class="hero"`) → `STYLES_WITH` refs.

### 1.4 CSS (`css.ts`)
- Unchanged. `StyleFile` nodes already carry `props.classes[]` (the resolution targets).

---

## 2. Central resolution — symbol table + per-edge resolvers

Refactor monolithic `resolveLocalRefs` into a symbol table + focused resolvers.

### 2.1 `SymbolTable` (`symbol-table.ts`)
Built once from all fragments. Lookups:
- `byName(name): GraphNode[]`
- `byFileAndName(file, name): GraphNode | undefined` (same-file resolution)
- `exportedFrom(file): string[]`
- `resolveImport(fromFile, specifier): { fileUid } | undefined` (relative-path import graph)
- `interfaceImplementors(name): uid | undefined` (DEPENDS_ON, preserves current behavior)
- `styleClassOwners(className): GraphNode[]` (StyleFile nodes defining the class)
- `componentsByName(name): GraphNode[]` (RENDERS)
- `functionsByName(name): GraphNode[]` (CALLS)

### 2.2 Per-edge resolvers
Each takes `(fragments, table)` and returns `{ nodes?: GraphNode[], edges: GraphEdge[] }`:

- **`resolveImportsExports`** — `IMPORTS`: relative specifier → repo File/Module via
  `resolveImport`; bare/unresolved specifier → an `ExternalDependency` node (deduped by
  name) and an edge to it. `EXPORTS`: file → exported symbol node.
- **`resolveCalls`** — precision rule: resolve only if (a) target defined in same file
  (`byFileAndName`), or (b) ref's `imported` + `fromModule` resolves to an indexed file
  exporting/defining the name. Ambiguous cross-file name matches are **dropped**; the
  resolver returns a `skipped` count surfaced via the indexer result. C# field-method
  calls resolve through the injection map.
- **`resolveRenders`** — component→component, same import precision rule.
- **`resolveHooks`** — `USES_HOOK` → in-repo `Hook` node when resolvable; library hooks
  (e.g. `useState` from `react`) → a `Hook` node backed by the `react`
  `ExternalDependency` (created/deduped).
- **`resolveStyles`** — `STYLES_WITH` class/href → owning `StyleFile` node(s) via
  `styleClassOwners` / path match.
- **`resolveDepends` / `resolveHandledBy` / `resolveExtendsImplements`** — extract current
  behavior into named functions; `IMPLEMENTS` now also written as a real edge.

### 2.3 ExternalDependency & Module nodes
- `ExternalDependency` (deduped by name) minted by `resolveImportsExports` / `resolveHooks`
  for specifiers not resolving to repo files.
- `Module` node per indexed file that has exports (the importable unit). Minted in
  `resolveImportsExports` (authoritative home, since it processes export refs): one per
  file with ≥1 `EXPORTS` ref. The structure pass (§3) does NOT mint Module nodes.

### 2.4 Orchestrator
`resolve(fragments, table): { nodes, edges }` runs all per-edge resolvers, concatenates
their nodes/edges, and returns them plus an aggregate `skipped` diagnostics object.

---

## 3. CONTAINS tree + indexer wiring

### 3.1 `buildStructureTree` (`structure.ts`)
Built centrally from the snapshot + fragment File/symbol nodes:
- One **`Project`** node (root; name from folder or `package.json`; `stacks[]`).
- One **`Folder`** node per directory in the scan (deduped).
- **`CONTAINS`** edges: `Project → top-level entries`, `Folder → children`,
  `File → its symbols` (group each fragment's non-File nodes under their File).
Returns `{ nodes, edges }` (Project + Folder nodes only; all CONTAINS edges). Module
nodes are NOT minted here (see §2.3).

### 3.2 Indexer (`indexer.ts`)
`assemble(fragments)` becomes:
```
table = buildSymbolTable(fragments)
tree  = buildStructureTree(root, fragments, snapshot)
res   = resolve(fragments, table)          // per-edge resolvers + minted nodes
cross = resolveCrossLayer(fragments)        // existing REQUESTS_API

nodes = fragmentNodes + tree.nodes + res.nodes
edges = tree.edges + res.edges + cross
return { nodes: dedupeByUid(nodes), edges }
```
Node dedupe by `uid` is required (ExternalDependency/Module/Folder can be minted by
multiple sources). `buildGraph` unchanged (init → clear → extract → assemble →
batchInsert), but its result gains `{ nodeCount, edgeCount, skipped }`.

### 3.3 Schema & tools
- No constraint change (`:Node` + `labelsFor` already generic). Add indexes
  `Project.name`, `ExternalDependency.name`.
- Tools: `getDependencies`/`getCallers` now traverse real `CALLS`/`RENDERS`/`USES_HOOK`;
  `getImpactAnalysis` genuinely transitive; dead-code query gains accuracy.

---

## 4. Testing & docs

### 4.1 Expanded fixture (`fixtures/sample-fullstack/`)
- `OrderRow.tsx` — child component → **RENDERS** (`OrderList` renders `OrderRow`).
- `useOrders.ts` — custom hook calling a same-file helper → in-repo **Hook**,
  **USES_HOOK** resolution, same-file **CALLS**.
- `OrderList.tsx` — imports `OrderRow`/`useOrders` (imported-name CALLS/RENDERS),
  `className="orders"` (**STYLES_WITH**), `react` import (**ExternalDependency**).
- `orders.css` — defines `.orders` (STYLES_WITH target).
- Folder layout exercises **CONTAINS** (Project → files, File → symbols).

### 4.2 Tests (TDD)
- Unit test per new unit: `SymbolTable`, `buildStructureTree`, `resolveImportsExports`,
  `resolveCalls`, `resolveRenders`, `resolveHooks`, `resolveStyles`.
- Expanded indexer integration test (fake store): assert each new node kind
  (`Project, Folder, Hook, Module, ExternalDependency`) and each new edge
  (`CONTAINS, CALLS, RENDERS, USES_HOOK, STYLES_WITH, EXPORTS, IMPORTS→external,
  IMPLEMENTS`) with correct endpoints.
- **Precision regression:** two `handle` functions in different files, no import between
  them → no cross-file `CALLS` edge.
- Existing React→API→C# chain test must still pass unchanged.
- Live Neo4j test extended to spot-check one new edge; stays skipped without Docker.

### 4.3 Docs reconciliation
Flip `neo4j-schema.md`, `code-graph-skill/SKILL.md`, `analyzers/README.md` from
"declared but not emitted" to "emitted," with precision caveats (CALLS same-file +
imported-name; ambiguous dropped). Update cypher-cookbook dead-code query.

### 4.4 Build gate
Mandatory `tsc --build` (full graph) EXIT 0 on every task before commit, plus `npm test`.

---

## 5. Out of scope (YAGNI)
- Full type-aware call resolution (no Roslyn / no TS type checker program) — heuristic
  precision rule only.
- Method-level (intra-class) call granularity in C# beyond field-dispatch.
- Cross-file CSS class resolution beyond `StyleFile.classes` membership.
- `runtime budget`/`status` CLI verbs (separate followup).
