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

The `EDGE_TYPES` and `NODE_KINDS` constants define the full **schema vocabulary**. The current extractors produce only a **subset** of that vocabulary. The table below documents exactly what is produced today versus what is reserved for future extractors.

### Node kinds

| Kind | Currently emitted? | Extractor |
|---|---|---|
| `File` | YES | tsx.ts, csharp.ts, html.ts |
| `Component` | YES | tsx.ts |
| `Function` | YES | tsx.ts |
| `Controller` | YES | csharp.ts |
| `Service` | YES | csharp.ts |
| `Class` | YES | csharp.ts (any C# class that is neither a Controller nor a Service) |
| `Endpoint` | YES | csharp.ts |
| `Template` | YES | html.ts |
| `StyleFile` | YES | css.ts |
| `Hook` | **NOT emitted** | No extractor creates `Hook` nodes. The TSX extractor emits `USES_HOOK` unresolved refs for `use`-prefixed calls, but never creates the target `Hook` node — so all `USES_HOOK` refs drop during resolution. |
| `ExternalDependency` | **NOT emitted** | No extractor creates `ExternalDependency` nodes. TSX emits `IMPORTS` unresolved refs with module specifier strings (e.g. `"react"`, `"./client"`) as targets, but no node has those strings as its `name`, so all `IMPORTS` refs drop during resolution. |
| `Project` | **NOT emitted** | Declared in schema, reserved for future use. |
| `Folder` | **NOT emitted** | Declared in schema, reserved for future use. |
| `Module` | **NOT emitted** | Declared in schema, reserved for future use. |

### Edges

| Relationship | Currently produced as resolved edges? | Notes |
|---|---|---|
| `REQUESTS_API` | YES | Resolved by `resolveCrossLayer()` via route-template matching (URL path vs. C# `[HttpVerb]` route). |
| `HANDLED_BY` | YES | Emitted as unresolved ref by csharp.ts; resolved by `resolveLocalRefs()` via controller class name lookup. |
| `DEPENDS_ON` | YES | Emitted as unresolved ref by csharp.ts (constructor params); resolved by `resolveLocalRefs()` via `implementorByInterface` or direct name lookup. |
| `EXTENDS` | YES | Emitted as unresolved ref by csharp.ts (non-`I`-prefixed bases); resolved by `resolveLocalRefs()` via name lookup. |
| `IMPLEMENTS` | YES | Emitted as unresolved ref by csharp.ts (`I`-prefixed bases); `resolveLocalRefs()` records the implementor but `IMPLEMENTS` itself is **skipped** in the resolution pass (the ref is used only to satisfy `DEPENDS_ON` lookups). As a result `IMPLEMENTS` edges are **not written** to the graph. |
| `IMPORTS` | **NOT produced** | Emitted as unresolved ref by tsx.ts (module specifier strings) and html.ts (script `src` values). `resolveLocalRefs()` attempts name lookup but module specifier strings do not match any node name, so these refs drop. |
| `USES_HOOK` | **NOT produced** | Emitted as unresolved ref by tsx.ts. No `Hook` nodes exist to resolve to, so all `USES_HOOK` refs drop. |
| `STYLES_WITH` | **NOT produced** | Emitted as unresolved ref by html.ts (`<link href="...">` values). `resolveLocalRefs()` attempts name lookup on the href string; `StyleFile` nodes use `file.relPath` as their `name`, so an exact path match would theoretically resolve, but in practice the bare href rarely equals the stored relPath. Effectively drops. |
| `CALLS` | **NOT produced** | Declared in schema vocabulary, not emitted by any current extractor. |
| `RENDERS` | **NOT produced** | Declared in schema vocabulary, not emitted by any current extractor. |
| `EXPORTS` | **NOT produced** | Declared in schema vocabulary, not emitted by any current extractor. |
| `CONTAINS` | **NOT produced** | Declared in schema vocabulary, not emitted by any current extractor. |

**Summary of the cross-layer chain:** The production path today is `Component -[REQUESTS_API]-> Endpoint -[HANDLED_BY]-> Controller -[DEPENDS_ON]-> Service`, plus `EXTENDS` on C# class hierarchies. This is the chain exercised by `getFrontendToBackendChain` and `getApiFlow`.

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
