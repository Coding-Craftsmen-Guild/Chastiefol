# Full-Stack Codebase Intelligence — Master Design Spec

**Date:** 2026-06-09
**Status:** Approved (brainstorming) — pending user spec review
**Author:** architecture session

---

## 0. Summary

A monorepo of **three Claude Code skills** plus the TypeScript packages they invoke,
modeled on the architecture/usability philosophy of the Excalidraw Diagram Skill
(`coleam00/excalidraw-diagram-skill`): a markdown `SKILL.md` that teaches Claude
deterministic procedures, backed by concrete tooling and generated artifacts.

The three skills, in dependency order:

1. **Runtime Orchestrator Skill** — the foundational "OS layer". Generates a
   `.runtime/` directory into ANY target repo (repo snapshot, architecture summary,
   prompt-cache boundaries, memory hierarchy, tool-routing table). Reusable by all
   other skills via a stable filesystem contract.
2. **Code Graph Skill** — builds a deterministic full-stack **Neo4j** codebase
   intelligence graph (React/TS/JS/C#/HTML/CSS). Consumes the runtime layer.
3. **Graph Test Bootstrapper Skill** — teaches the *consuming* agent to generate and
   run repo-specific tests proving the graph is trustworthy (one-time token spend,
   then downstream agents trust the graph instead of re-deriving).

### Decisions locked during brainstorming

| Question | Decision |
| --- | --- |
| Primary goal | Spec-faithful generic skill, repo-agnostic |
| Tool runtime | Node.js + TypeScript |
| Frontend/JS parsing | TypeScript Compiler API |
| C#/HTML/CSS parsing | Structural / regex passes (no Roslyn dependency) |
| Graph backend | **Neo4j only** (official bolt driver) |
| Decomposition | Monorepo; runtime built first, then code-graph, then test-bootstrapper |
| Runtime form | Markdown skill + generated `.runtime/` artifacts |
| Parser strategy | Pluggable `ExtractorProvider` interface (depends-style); native extractors for the 6 spec languages |
| `depends` tool | Documented as a droppable provider for Java/C++/Ruby later (it supports NONE of the 6 spec languages and has no native Neo4j export) |
| Verification | Minimal deterministic fixtures we ship + a Test Bootstrapper skill that makes consuming agents generate their own repo tests |
| Spec format | One master spec (this doc) with per-skill sections |

### Design philosophy (non-negotiable)

This is **NOT RAG**. It is a deterministic full-stack code intelligence graph for LLM
reasoning. It prioritizes **structure over text, relationships over similarity, graph
queries over embeddings, correctness over heuristics.**

---

## 1. Repository structure

```
chastiefol-skill/                      (repo root, npm workspaces)
├─ README.md                           # one-line install + what-is-this
├─ package.json                        # workspaces: packages/*, no app code here
├─ tsconfig.base.json
├─ skills/
│   ├─ runtime-orchestrator-skill/
│   │   ├─ SKILL.md
│   │   ├─ cache-strategy.md
│   │   ├─ routing-rules.md
│   │   ├─ context-compression.md
│   │   ├─ memory-hierarchy.md
│   │   ├─ execution-modes.md
│   │   ├─ token-budget.md
│   │   └─ installers/                 # bootstrap docs + scripts that write .runtime/
│   ├─ code-graph-skill/
│   │   ├─ SKILL.md                    # graph-truth system prompt
│   │   ├─ neo4j-schema.md
│   │   ├─ cypher-cookbook.md
│   │   ├─ analyzers/                  # one doc per extractor
│   │   └─ tools/                      # one doc per Claude tool
│   └─ graph-test-bootstrapper-skill/
│       └─ SKILL.md
├─ packages/
│   ├─ core/        # GraphStore + ExtractorProvider interfaces, shared types, logger
│   ├─ runtime/     # snapshot, architecture summarizer, cache planner, memory, routing
│   ├─ code-graph/  # scanner, extractors, resolver, graph builder, neo4j client, tools
│   └─ cli/         # `runtime` and `code-graph` bin entrypoints
├─ fixtures/
│   └─ sample-fullstack/               # mini React + C# repo exercising the full chain
└─ docs/superpowers/specs/             # this spec
```

**Separation principle:** `skills/*/SKILL.md` are pure markdown guidance (how Claude
Code skills work). `packages/*` hold the deterministic TypeScript the skills invoke via
the CLI. This is the markdown-skill + generated-artifacts model.

---

## 2. Runtime Orchestrator Skill (foundation)

### 2.1 Generated artifact layout

`runtime bootstrap` writes into ANY target repo:

```
<target-repo>/.runtime/
├─ manifest.json            # runtime version, generated-at, stack fingerprint, contract version
├─ snapshot.json            # file tree + content hashes + layer tags + sizes
├─ architecture.md          # auto-generated architecture summary
├─ cache/
│   ├─ cache-boundaries.json  # ordered stable→volatile prefixes (L0..L3)
│   └─ cache-manifest.json    # cacheable units, TTL hints, invalidation hashes
├─ memory/
│   ├─ index.json           # memory hierarchy registry (peer-skill discovery)
│   ├─ project.md           # durable project facts
│   └─ skills/              # per-skill memory slots, e.g. code-graph.json
└─ routing/
    └─ routing-table.json   # intent → tool/skill routing + execution-mode rules
```

### 2.2 The thirteen required concerns

| Concern | Realization |
| --- | --- |
| Prompt caching strategy | `cache-strategy.md`: order context stable→volatile; never interleave volatile data into a stable prefix. |
| Cache hierarchy | 4 tiers — L0 system/skill prompts → L1 architecture summary → L2 snapshot/graph schema → L3 task data. Emitted as ordered `cache-boundaries.json`. |
| Cache boundary generation | `runtime cache plan` computes boundaries from content hashes; a tier invalidates only when its hash changes. |
| Context compression rules | `context-compression.md`: prefer snapshot/graph queries over raw reads; summarize-then-drop; reference by path+hash, not inlined content. |
| Memory hierarchy | `.runtime/memory/` with `index.json` registry; durable (`project.md`) vs ephemeral (`skills/*`). |
| Query planning | `routing-rules.md`: answerable from snapshot? from a skill index (e.g. code-graph)? only then read files. |
| Tool routing | `routing-table.json` maps intent → preferred tool/skill (dependency question → code-graph query, not grep). |
| Execution modes | `execution-modes.md`: `index` (one-time heavy), `incremental` (watch), `query` (read-only cheap), `bootstrap`. |
| Token budget management | `token-budget.md`: per-mode budgets; degrade by dropping L3 before L2. `runtime budget` reports estimates. |
| Repository snapshot generation | `runtime snapshot` → `snapshot.json`. |
| Project architecture summarization | `runtime summarize` → `architecture.md` (deterministic: detected stacks, entry points, layer map). |
| Runtime installation commands | `runtime init` / `runtime bootstrap` (single-instruction install). |
| Runtime bootstrap process | Ordered: detect stack → snapshot → summarize → cache plan → memory init → routing init → write manifest. |

### 2.3 Reusability contract (the "OS layer")

Other skills get a stable, versioned filesystem API:

- Read `.runtime/snapshot.json` to scope work.
- Read `.runtime/memory/index.json` to discover peer-skill data.
- Register own outputs in `.runtime/memory/skills/<name>.json`.
- Contract version stamped in `manifest.json`; consumers check compatibility.

### 2.4 `runtime` CLI

`init`, `bootstrap`, `snapshot`, `summarize`, `cache plan`, `budget`, `status`.

### 2.5 SKILL.md enforcement (runtime)

- Always bootstrap the runtime before heavy work; reuse existing `.runtime/` if fresh.
- Plan queries against snapshot/memory before reading files.
- Respect cache hierarchy ordering; do not pollute stable prefixes.
- Stay within the active execution mode's token budget; degrade gracefully.

---

## 3. Code Graph Skill (consumer)

### 3.1 Pipeline

`scan → extract → normalize → resolve cross-layer → load to Neo4j`

Consumes the runtime: reads `.runtime/snapshot.json` to scope the scan; registers graph
location + stats in `.runtime/memory/skills/code-graph.json`.

### 3.2 Scanner

Walks the repo honoring `.gitignore`. Tags each file `frontend | backend | shared` by
extension + path heuristics. Dispatches to the first matching extractor.

### 3.3 Pluggable extractors

```ts
interface ExtractorProvider {
  readonly languages: string[];
  supports(file: ScannedFile): boolean;
  extract(file: ScannedFile): RawGraphFragment; // nodes + edges, refs possibly unresolved
}
```

Native providers shipped:

- **TsxProvider** (TS/JS/React) — TypeScript Compiler API. Detects components
  (function/arrow returning JSX), hooks (`useX`), imports/exports, calls, and API calls
  (`fetch`, `axios.*`, custom client methods) → emits unresolved `REQUESTS_API` edges
  carrying the URL/route literal.
- **CSharpProvider** (C#) — structural pass. Classes, `[ApiController]`/`Controller`
  base, `[Route]`/`[HttpGet]` attributes → endpoints; services (DI registration +
  constructor injection); `EXTENDS`/`IMPLEMENTS`/`DEPENDS_ON`.
- **HtmlProvider** — templates, `<script src>`, `<link>`, class usage.
- **CssProvider** — CSS/SCSS files, class selectors (targets for `STYLES_WITH`).

`depends` documented as a droppable provider for Java/C++/Ruby via a JSON→fragment
adapter on the same interface.

### 3.4 Cross-layer resolver (critical)

After extraction, match frontend `REQUESTS_API` URL literals against backend endpoint
route templates (normalize `/api/users/{id}` ↔ `/api/users/123`, method-aware).
Produces the full chain:

`Component → REQUESTS_API → Endpoint → HANDLED_BY → Controller → CALLS → Service → DEPENDS_ON → dependency`

### 3.5 Neo4j-only graph layer

Abstraction so raw Cypher isn't scattered:

- `Neo4jClient`: `runQuery()`, `createNode()`, `createRelationship()` (bolt-driver wrapper).
- `GraphBuilder`: `upsertNode()`, `upsertEdge()`, `batchInsert()`, `clearGraph()`,
  `incrementalUpdate()` — all idempotent via `MERGE` on stable keys.

### 3.6 `code-graph` CLI

`init` (bootstraps runtime if absent + writes config), `index [path]`,
`watch` (incremental on change → `incrementalUpdate`), `query <name|cypher>`.

### 3.7 Claude tool interface (JSON-only output)

Invoked via `code-graph query --tool <name>`:
`analyzeRepository()`, `getDependencies(symbol)`, `getCallers(symbol)`,
`getImpactAnalysis(symbol)`, `getFrontendToBackendChain(component)`, `getApiFlow(endpoint)`.

### 3.8 SKILL.md enforcement (graph-truth)

- Always query the graph BEFORE reading files.
- Never guess dependencies; prefer graph truth over heuristics.
- If the graph is missing data → request re-index, do not improvise.
- Minimize context usage; use deterministic reasoning only.

---

## 4. Neo4j schema

### 4.1 Idempotency

Every node MERGEs on a stable composite key:
`uid = sha1(layer + ':' + kind + ':' + path + ':' + name)`. **Every node carries the
umbrella `:Node` label** (so the global `uid` uniqueness constraint applies) **plus its
kind and layer labels** applied additively (`:Node:File:Backend`, `:Node:Component`, …)
for kind+layer filtering.

### 4.2 Node labels (key properties)

| Label | Key props |
| --- | --- |
| `Project` | name, root, stacks[] |
| `Folder` | path, layer |
| `File` | path, layer, language, hash |
| `Module` | path, name |
| `Component` | name, file, isDefault |
| `Hook` | name, file |
| `Function` | name, file, signature |
| `Class` | name, file, layer |
| `Controller` | name, file, routePrefix |
| `Service` | name, file |
| `Endpoint` | method, route, controller |
| `Template` | path |
| `StyleFile` | path |
| `ExternalDependency` | name, version |

### 4.3 Relationship types

`IMPORTS, EXPORTS, CALLS, RENDERS, USES_HOOK, STYLES_WITH, REQUESTS_API, HANDLED_BY,
DEPENDS_ON, EXTENDS, IMPLEMENTS, CONTAINS`
(`CONTAINS` builds the Project→Folder→File→symbol tree.)

### 4.4 Constraints & indexes (created on `init`)

```cypher
CREATE CONSTRAINT node_uid IF NOT EXISTS FOR (n:Node) REQUIRE n.uid IS UNIQUE;
CREATE INDEX file_path   IF NOT EXISTS FOR (f:File)      ON (f.path);
CREATE INDEX endpoint_rt IF NOT EXISTS FOR (e:Endpoint)  ON (e.route);
CREATE INDEX comp_name   IF NOT EXISTS FOR (c:Component) ON (c.name);
CREATE INDEX fn_name     IF NOT EXISTS FOR (fn:Function) ON (fn.name);
```

### 4.5 Incremental update model

`watch` recomputes fragments for changed files only, then `DETACH DELETE` nodes whose
`uid` belongs to a changed file and re-MERGEs — consistent without full rebuild.

---

## 5. Graph Test Bootstrapper Skill

Captures the "agents configure their own tests" requirement. A markdown skill that, when
installed, instructs the consuming agent to:

1. Read `.runtime/snapshot.json` + the built graph to discover the repo's actual stack
   and a few real cross-layer chains.
2. Generate repo-specific assertions (e.g. "component X must reach endpoint Y") and a
   runnable test file using the repo's own test runner.
3. Run them, confirm pass, and record success in `.runtime/memory/skills/graph-test.json`.
4. From then on, downstream agents trust the graph (intelligence system) instead of
   re-deriving — the one-time token spend, then switch to graph intelligence.

---

## 6. Verification (what WE ship)

- `fixtures/sample-fullstack/`: one React component calling `/api/orders/{id}` via fetch;
  one C# `OrdersController` with that route delegating to `OrderService`.
- Integration test asserts the resolver produces the full
  `Component → REQUESTS_API → Endpoint → HANDLED_BY → Controller → CALLS → Service`
  chain in Neo4j. Skipped with a clear message if `NEO4J_URI` is unset.
- Unit tests per extractor against small fixture files (TDD for parsers).

---

## 7. Example workflows (documented in `cypher-cookbook.md`)

1. **Index a repo:** `code-graph init` → `code-graph index .`
2. **Trace React → API → C# flow:** `getFrontendToBackendChain('OrderList')`
3. **Impact analysis of modifying a service:** `getImpactAnalysis('OrderService')`
   (transitive inbound `CALLS`/`HANDLED_BY`/`REQUESTS_API`).
4. **Finding dead code:** nodes with no inbound `CALLS`/`RENDERS`/`IMPORTS`.

---

## 8. Out of scope (YAGNI)

- Embeddings / vector search (explicitly not RAG).
- Non-Neo4j graph backends (Neo4j-only decision).
- Roslyn / full C# semantic analysis (structural pass only).
- Java/C++/Ruby extractors (interface allows them; not shipped).
- GUI / web dashboard.
```
