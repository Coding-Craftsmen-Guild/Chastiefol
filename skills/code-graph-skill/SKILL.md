---
name: code-graph
description: Use to answer dependency, impact, call-graph, and frontend-to-backend questions from a deterministic Neo4j code-intelligence graph instead of grepping files. Query the graph BEFORE reading files; re-index if the graph is missing data.
---

# Code Graph Skill

## What this is

A deterministic full-stack code-intelligence graph: structure over text, relationships over similarity, graph queries over embeddings, correctness over heuristics. This is NOT RAG.

The graph ingests TypeScript/TSX frontend code, C# backend code, HTML templates, and CSS/SCSS stylesheets into a Neo4j property graph. Every import, call, render, API request, dependency injection, and inheritance relationship becomes a typed edge. Questions about dependencies, callers, blast radius, and frontend-to-backend chains are answered by traversing edges — not by grepping files or guessing.

## Depends on the Runtime Orchestrator

This skill integrates with the Runtime Orchestrator. It reads `.runtime/snapshot.json` to scope which repository paths to index, and registers its own state in `.runtime/memory/skills/code-graph.json`. Ensure the Runtime Orchestrator is initialized before first use.

## Install & index

### 1. Start Neo4j

```bash
docker compose up -d
```

This starts `neo4j:5` on ports **7474** (HTTP browser) and **7687** (Bolt). Default credentials: `neo4j` / `testpassword` (as configured in `docker-compose.yml`).

### 2. Initialize the schema

```bash
node packages/cli/dist/code-graph-cli.js init .
```

Creates the uniqueness constraint and indexes in Neo4j. Safe to re-run (all statements use `IF NOT EXISTS`).

### 3. Index the repository

```bash
node packages/cli/dist/code-graph-cli.js index .
```

Walks the repository, extracts nodes and relationships from every supported file, and MERGEs them into Neo4j. Idempotent: re-running the same codebase produces an identical graph.

### 4. (Optional) Watch for changes

```bash
node packages/cli/dist/code-graph-cli.js watch .
```

Watches the filesystem. When a file changes, a 300 ms debounce timer fires and performs a **full graph refresh** (clear + reinsert all nodes and edges). See the Watch mode semantics note below.

### Configuration

The CLI reads configuration from (in order of precedence):

1. **`.code-graph.json`** in the repository root — JSON object with `uri`, `user`, `password` keys.
2. **Environment variables**: `NEO4J_URI` (default `bolt://localhost:7687`), `NEO4J_USER` (default `neo4j`), `NEO4J_PASSWORD` (default `neo4j`).

## Graph-truth enforcement rules

These rules govern how this skill reasons. Follow them without exception.

1. **Query the graph before reading files.** Never open a source file to answer a dependency or call-graph question without first querying the graph.
2. **Never guess dependencies.** If the graph does not contain a relationship, do not infer one from naming conventions or file proximity.
3. **Prefer graph truth over heuristics.** A graph edge is authoritative. A pattern match on source text is not.
4. **If the graph is missing data, request re-index.** Do not improvise or hallucinate missing edges. Instruct the user to run `index .` and then re-query.
5. **Minimize context.** Extract only the subgraph needed to answer the question. Do not load the full graph into context.
6. **Deterministic reasoning only.** Every answer must be traceable to a specific node, edge, or path returned by a Cypher query.

## The 6 tools

All tools are invoked via the `query` command and emit **JSON only** to stdout.

```bash
node packages/cli/dist/code-graph-cli.js query <path> --tool <name> [--symbol <s>] [--cypher <c>]
```

### `analyzeRepository`

Counts nodes in the graph by label.

```bash
node packages/cli/dist/code-graph-cli.js query . --tool analyzeRepository
```

No `--symbol` required. Returns an array of `{ label, count }` objects.

---

### `getDependencies`

Returns the direct imports and dependencies of the named symbol.

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getDependencies --symbol <name>
```

---

### `getCallers`

Returns every node that calls or renders the named symbol.

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getCallers --symbol <name>
```

---

### `getImpactAnalysis`

Returns all nodes transitively reachable inbound from the named symbol — the blast radius of a change.

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getImpactAnalysis --symbol <name>
```

---

### `getFrontendToBackendChain`

Traces the full path from a React component through its API request to the C# controller and services that handle it. `--symbol` is the component name.

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getFrontendToBackendChain --symbol OrderList
```

**Proven output (verified against live Neo4j):**

```json
{
  "component": "OrderList",
  "chains": [
    {
      "path": ["OrderList", "GET api/orders/{id}", "OrdersController", "OrderService"]
    }
  ]
}
```

---

### `getApiFlow`

Traces a C# endpoint route from its matched URL pattern through the controller and into the services it depends on. `--symbol` is the endpoint route.

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getApiFlow --symbol "api/orders/{id}"
```

---

## Current coverage

The full edge vocabulary is now emitted. All 11 relationship types are produced as resolved graph edges:

- **CONTAINS** — project/folder/file containment tree (`Project → Folder → File → symbol`).
- **IMPORTS** — relative-path imports link to a repo `File`; bare specifiers link to an `ExternalDependency` node.
- **EXPORTS** — file/module to each exported symbol node.
- **CALLS** — function-to-function call edges. Resolved via same-file definitions, imports that resolve to an indexed file, and C# DI field dispatch (`_field.Method()`). Ambiguous cross-file matches with no import are dropped and counted in a `skipped` return value. In-repo hook calls emit both `CALLS` and `USES_HOOK`.
- **RENDERS** — JSX `<Component/>` resolved to the matching `Component` node. Ambiguous names (multiple components share the name) are dropped. Lowercase intrinsic tags (`div`, `span`) are ignored.
- **USES_HOOK** — resolves to an in-repo `Hook` node, or to a shared library `Hook` node (e.g. `useState` → `Hook` with `props.library: true`) for third-party hooks.
- **STYLES_WITH** — links `className="..."` (TSX) and `class="..."` / `<link href>` (HTML) to the `StyleFile` defining that CSS class.
- **REQUESTS_API** — React component/hook `fetch`/`axios` call matched to a C# endpoint route.
- **HANDLED_BY** — C# `Endpoint` → `Controller`.
- **DEPENDS_ON** — C# constructor injection: `Controller`/`Service` → `Service`.
- **EXTENDS** — C# class inheritance.

**IMPLEMENTS** is internal only: the resolution pass uses it to satisfy `DEPENDS_ON` lookups but does not write an `IMPLEMENTS` edge to the graph unless the interface itself has a node (rare).

**Precision caveats:** CALLS drops ambiguous cross-file matches (no import linking them); the `skipped` count is returned from indexing. RENDERS drops ambiguous component names. C# CALLS is class-to-class via DI field dispatch, not method-level. Route wildcard matching has no specificity tie-breaking. The regex-based C#/HTML/CSS extractors have no comment or string-literal awareness.

See [neo4j-schema.md](./neo4j-schema.md) for the full per-relationship and per-node-kind reference table.

### Watch mode semantics

The `watch` command uses a **debounced full graph refresh** (300 ms window). It does NOT perform true per-file incremental updates. `REQUESTS_API` edges are cross-layer — they match frontend URL literals against all backend `Endpoint` nodes — so a correct incremental update would require re-running cross-layer resolution over the full fragment set regardless. The debounce window coalesces rapid saves into one rebuild cycle.

## Companion documentation

| Document | Purpose |
|---|---|
| [neo4j-schema.md](./neo4j-schema.md) | Node labels, relationship types, label scheme, uid rule, schema statements |
| [cypher-cookbook.md](./cypher-cookbook.md) | Runnable workflow examples with CLI commands and raw Cypher |
| [analyzers/README.md](./analyzers/README.md) | Per-extractor reference: what each language extractor detects and emits |
| [tools/README.md](./tools/README.md) | Per-tool reference: parameters, output shape, proven examples |
