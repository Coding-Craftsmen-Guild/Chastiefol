# Neo4j Schema

This document describes the graph schema created by `init` and populated by `index`.

## Node labels

Every node in the graph carries three labels simultaneously: `:Node`, the kind label, and the capitalized layer label. This is called the additive-label scheme.

**Format:** `:Node:<Kind>:<Layer>`

**Example:** A service in the backend layer is labeled `:Node:Service:Backend`.

### Additive-label scheme

| Label tier | Values | Purpose |
|---|---|---|
| Base | `Node` | Universal — every node in the graph |
| Kind | see table below | What the node structurally is |
| Layer | `Frontend`, `Backend`, `Shared` | Which layer of the stack it belongs to |

Layer values are `frontend`, `backend`, and `shared` (the `Layer` type). In practice the current extractors tag TypeScript/TSX/JS/JSX/CSS/SCSS/HTML files as `frontend` and C# files as `backend`. The capitalized label forms are `Frontend`, `Backend`, `Shared`. There is no `Style` or `External` layer.

### Node kind reference

| Kind label | Key properties | Description |
|---|---|---|
| `Project` | `name`, `path` | Repository root |
| `Folder` | `name`, `path` | Directory in the project tree |
| `File` | `name`, `path` | Source file (any language) |
| `Module` | `name`, `path` | Logical module grouping |
| `Component` | `name`, `path`, `layer` | React component (TSX) |
| `Hook` | `name`, `path`, `layer` | React hook (TSX) |
| `Function` | `name`, `path`, `layer` | Free function or method |
| `Class` | `name`, `path`, `layer` | Class definition |
| `Controller` | `name`, `path`, `layer` | ASP.NET controller |
| `Service` | `name`, `path`, `layer` | Injected service class |
| `Endpoint` | `name`, `route`, `method`, `path`, `layer` | HTTP endpoint on a controller |
| `Template` | `name`, `path`, `layer` | HTML template file |
| `StyleFile` | `name`, `path`, `layer` | CSS or SCSS file |
| `ExternalDependency` | `name` | npm package or NuGet reference |

### Node properties

Every node stores at minimum:

| Property | Type | Description |
|---|---|---|
| `uid` | string | SHA-1 hash: `sha1(layer:kind:path:name)` — primary identity |
| `kind` | string | Capitalized kind string, exactly matching the NodeKind label (e.g. `"Service"`, `"Controller"`, `"Component"`) |
| `name` | string | Symbol name |
| `path` | string | Absolute or repo-relative file path |
| `layer` | string | Stack layer: `frontend`, `backend`, or `shared` |

## Uid idempotency rule

Every node is created via `MERGE` on `uid`. The uid is computed deterministically as:

```
sha1(layer:kind:path:name)
```

Indexing the same repository twice produces identical nodes. Re-indexing a changed file first DETACH DELETEs all nodes for that path, then re-MERGEs — so stale nodes are never left behind.

## Relationship types

| Relationship | Source → Target | Meaning |
|---|---|---|
| `IMPORTS` | File / Module → File / ExternalDependency | Static import statement |
| `EXPORTS` | File / Module → Symbol | Symbol is exported from this module |
| `CALLS` | Function / Method → Function / Method | Direct function call |
| `RENDERS` | Component → Component | JSX render of a child component |
| `USES_HOOK` | Component → Hook | React hook invocation |
| `STYLES_WITH` | Component / Template → StyleFile | CSS class or stylesheet reference |
| `REQUESTS_API` | Component / Hook → Endpoint | `fetch` or `axios` call matched to a C# route |
| `HANDLED_BY` | Endpoint → Controller | Endpoint is implemented on this controller |
| `DEPENDS_ON` | Controller / Service → Service | Constructor-injected dependency |
| `EXTENDS` | Class / Controller / Service → Class | Inheritance |
| `IMPLEMENTS` | Class / Service → Class (interface) | Interface implementation |
| `CONTAINS` | Folder / File → Symbol | Containment (file owns its top-level declarations) |

## Emitted vs. declared

The `EDGE_TYPES` and `NODE_KINDS` constants define the full **schema vocabulary**. The tables below document exactly what is produced by the current extractors.

### Node kinds

All 14 node kinds are now instantiated:

| Kind | Emitted? | Extractor |
|---|---|---|
| `Project` | YES | indexer bootstrap — one node per indexed root |
| `Folder` | YES | indexer bootstrap — one node per directory in the project tree |
| `File` | YES | tsx.ts, csharp.ts, html.ts |
| `Module` | YES | tsx.ts — created for files that export at least one symbol |
| `Component` | YES | tsx.ts |
| `Hook` | YES | tsx.ts — in-repo `use`-prefixed functions get a `Hook` node; unknown hooks (e.g. `useState`) get a shared library `Hook` node with `props.library: true` |
| `Function` | YES | tsx.ts |
| `Class` | YES | csharp.ts — any C# class that is neither a `Controller` nor a `Service` |
| `Controller` | YES | csharp.ts |
| `Service` | YES | csharp.ts |
| `Endpoint` | YES | csharp.ts |
| `Template` | YES | html.ts |
| `StyleFile` | YES | css.ts |
| `ExternalDependency` | YES | tsx.ts — one node per unique bare package specifier (e.g. `react`, `@scope/pkg`); deduped by package name |

### Edges

All 11 relationship types are produced as resolved edges:

| Relationship | Produced? | Notes |
|---|---|---|
| `CONTAINS` | YES | Forms the tree `Project → root Folder → Folder(s) → File → symbols`. |
| `IMPORTS` | YES | Relative path imports link to the target repo `File`; bare specifiers (e.g. `react`, `@scope/pkg`) link to an `ExternalDependency` node. |
| `EXPORTS` | YES | Links a file (and its `Module` node) to each exported symbol node. |
| `CALLS` | YES | Resolved via: (a) same-file definitions, (b) imported names whose relative import resolves to an indexed file defining the name, (c) for C#, injected dependency type via `_field.Method()` member access mapped through the interface→implementor DI map. Ambiguous cross-file name matches with no import are dropped; the indexer returns a `skipped` count. In-repo hook calls also emit a `CALLS` edge in addition to `USES_HOOK`. |
| `RENDERS` | YES | Resolves a JSX `<Component/>` usage to the matching `Component` node only when exactly one component matches the name; ambiguous matches are dropped. Lowercase intrinsic tags (`div`, `span`, etc.) are ignored. |
| `USES_HOOK` | YES | Resolves to an in-repo `Hook` node, or to a minted library `Hook` node (e.g. `useState` → shared `Hook` with `props.library: true`) for hooks not defined in the repository. |
| `STYLES_WITH` | YES | Links `className="..."` usage in TSX and `class="..."` / `<link href>` in HTML to the `StyleFile` defining that CSS class. |
| `REQUESTS_API` | YES | Resolved by `resolveCrossLayer()` via route-template matching (URL path vs. C# `[HttpVerb]` route). |
| `HANDLED_BY` | YES | Emitted as unresolved ref by csharp.ts; resolved by `resolveLocalRefs()` via controller class name lookup. |
| `DEPENDS_ON` | YES | Emitted as unresolved ref by csharp.ts (constructor params); resolved by `resolveLocalRefs()` via `implementorByInterface` or direct name lookup. |
| `EXTENDS` | YES | Emitted as unresolved ref by csharp.ts (non-`I`-prefixed bases); resolved by `resolveLocalRefs()` via name lookup. |
| `IMPLEMENTS` | Internal only | Emitted as unresolved ref by csharp.ts (`I`-prefixed bases); `resolveLocalRefs()` records the implementor to satisfy `DEPENDS_ON` lookups but does **not** write an `IMPLEMENTS` edge to the graph. An `IMPLEMENTS` edge is emitted only in the rare case where the interface itself has a node in the graph. |

### Precision caveats

- **CALLS resolution scope:** same-file definitions and imports that resolve to an indexed file are matched exactly. Ambiguous cross-file matches (same function name, no import linking them) are silently dropped and counted in the `skipped` return value. C# CALLS is class-to-class via DI field dispatch (`_field.Method()`), not method-level.
- **RENDERS resolution:** ambiguous JSX component names (multiple components share the name) are dropped rather than guessed. Intrinsic lowercase HTML tags are never matched.
- **USES_HOOK library nodes:** hooks from third-party packages (e.g. `useState`, `useSelector`) are resolved to a shared library `Hook` node per hook name (`props.library: true`), not per package. They are deduped across the graph.
- **STYLES_WITH:** matches `className="..."` in TSX and `class="..."` / `<link href>` in HTML against the set of class names defined in indexed `StyleFile` nodes.
- **Route wildcard matching** has no specificity tie-breaking; ambiguous routes may produce non-deterministic `REQUESTS_API` edges.
- **Regex-based extractors (C#, HTML, CSS):** no comment or string-literal awareness; a pattern inside a comment is treated the same as live code.

**Summary of the cross-layer chain:** The primary traversal path is `Component -[REQUESTS_API]-> Endpoint -[HANDLED_BY]-> Controller -[DEPENDS_ON]-> Service`, plus `EXTENDS` on C# class hierarchies. CALLS, RENDERS, USES_HOOK, CONTAINS, IMPORTS, EXPORTS, and STYLES_WITH are now also present as real edges. This is the chain exercised by `getFrontendToBackendChain` and `getApiFlow`.

## Schema statements

The following DDL is executed by `node packages/cli/dist/code-graph-cli.js init .`. All statements are idempotent (`IF NOT EXISTS`).

```cypher
CREATE CONSTRAINT node_uid IF NOT EXISTS FOR (n:Node) REQUIRE n.uid IS UNIQUE
```

```cypher
CREATE INDEX file_path IF NOT EXISTS FOR (f:File) ON (f.path)
```

```cypher
CREATE INDEX endpoint_rt IF NOT EXISTS FOR (e:Endpoint) ON (e.route)
```

```cypher
CREATE INDEX comp_name IF NOT EXISTS FOR (c:Component) ON (c.name)
```

```cypher
CREATE INDEX fn_name IF NOT EXISTS FOR (fn:Function) ON (fn.name)
```

## Incremental update (watch mode)

The `watch` command monitors the filesystem. When a file changes, a 300 ms debounce timer fires and performs a **full graph refresh** (clear + reinsert all nodes and edges). This approach is used rather than true per-file incremental updates because `REQUESTS_API` edges are cross-layer: correctly rebuilding them requires matching frontend URL literals against all backend `Endpoint` nodes across the entire codebase. A single-file update cannot reconstruct these edges accurately.

The graph therefore reflects the current state of the repository after each debounce window, with all cross-layer edges intact. For an immediate point-in-time snapshot, run `index .` manually.
