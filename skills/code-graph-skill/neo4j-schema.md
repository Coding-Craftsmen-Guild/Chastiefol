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
| Layer | `Frontend`, `Backend`, `Style`, `External` | Which layer of the stack it belongs to |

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
| `kind` | string | Lowercase kind string (e.g. `"service"`) |
| `name` | string | Symbol name |
| `path` | string | Absolute or repo-relative file path |
| `layer` | string | Stack layer: `frontend`, `backend`, `style`, `external` |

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

The `watch` command monitors the filesystem. When a file changes:

1. All nodes with `path` matching the changed file are **DETACH DELETE**d (edges are removed automatically).
2. The extractor for that file type re-runs and re-MERGEs nodes and edges.

The graph therefore reflects the current state of each file without requiring a full re-index.
