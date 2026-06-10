# Tools

The six built-in query tools. All tools are invoked via the `query` CLI command and emit JSON only to stdout.

```bash
node packages/cli/dist/code-graph-cli.js query <path> --tool <name> [--symbol <value>]
```

`<path>` is the repository root (use `.` when already in the repo root).

---

## `analyzeRepository`

Counts all nodes in the graph, grouped by label.

### Invocation

```bash
node packages/cli/dist/code-graph-cli.js query . --tool analyzeRepository
```

No `--symbol` parameter.

### Output shape

```json
{
  "nodeCounts": [
    { "label": "<string>", "count": <number> },
    ...
  ]
}
```

### Proven output (verified against live Neo4j, fixture repository)

```json
{
  "nodeCounts": [
    { "label": "File",       "count": 3 },
    { "label": "Service",    "count": 1 },
    { "label": "Component",  "count": 1 },
    { "label": "Controller", "count": 1 },
    { "label": "Endpoint",   "count": 1 }
  ]
}
```

### Use when

- Confirming the graph is populated after indexing.
- Getting an at-a-glance inventory of what was extracted.
- Debugging missing nodes (e.g., expected 5 services, found 2).

---

## `getDependencies`

Returns the direct outbound dependencies of a named symbol: its imports, the services it depends on, and the components or hooks it uses.

### Invocation

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getDependencies --symbol <name>
```

### Parameters

| Parameter | Required | Description |
|---|---|---|
| `--symbol` | yes | The `name` property of the node to inspect |

### Output shape

```json
{
  "symbol": "<string>",
  "dependencies": [
    {
      "name": "<string>",
      "kind": "<string>",
      "path": "<string>",
      "relationship": "<RELATIONSHIP_TYPE>"
    }
  ]
}
```

---

## `getCallers`

Returns every node that directly calls or renders the named symbol.

### Invocation

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getCallers --symbol <name>
```

### Parameters

| Parameter | Required | Description |
|---|---|---|
| `--symbol` | yes | The `name` property of the target node |

### Output shape

```json
{
  "symbol": "<string>",
  "callers": [
    {
      "name": "<string>",
      "kind": "<string>",
      "path": "<string>",
      "relationship": "<RELATIONSHIP_TYPE>"
    }
  ]
}
```

---

## `getImpactAnalysis`

Returns all nodes that transitively reach the named symbol via inbound edges. This is the blast radius: every node that could break or require a change if the named symbol's interface changes.

### Invocation

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getImpactAnalysis --symbol <name>
```

### Parameters

| Parameter | Required | Description |
|---|---|---|
| `--symbol` | yes | The `name` property of the symbol being changed |

### Output shape

```json
{
  "symbol": "<string>",
  "impactedNodes": [
    {
      "name": "<string>",
      "kind": "<string>",
      "path": "<string>",
      "hops": <number>
    }
  ]
}
```

`hops` is the shortest path length from the impacted node to the target symbol. Nodes with lower `hops` are more directly affected.

---

## `getFrontendToBackendChain`

Traces the complete path from a React component through its `fetch`/`axios` API call, through the matched C# endpoint, through the controller, and into the services the controller depends on.

### Invocation

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getFrontendToBackendChain --symbol <ComponentName>
```

### Parameters

| Parameter | Required | Description |
|---|---|---|
| `--symbol` | yes | The React component `name` (e.g., `OrderList`) |

### Output shape

```json
{
  "component": "<string>",
  "chains": [
    {
      "path": ["<string>", ...]
    }
  ]
}
```

Each entry in `path` is a node `name`. The sequence always follows: Component → Endpoint route → Controller → Service(s).

### Proven output (verified against live Neo4j)

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getFrontendToBackendChain --symbol OrderList
```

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

### Use when

- Understanding which backend services a frontend component ultimately depends on.
- Tracing a user-visible feature to its data source.
- Planning a backend refactor and needing to know which frontend components are affected.

---

## `getApiFlow`

Traces a C# endpoint route from the matched URL pattern through the controller that handles it and into the services the controller depends on.

### Invocation

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getApiFlow --symbol <route>
```

### Parameters

| Parameter | Required | Description |
|---|---|---|
| `--symbol` | yes | The endpoint route (e.g., `api/orders/{id}`) |

### Output shape

```json
{
  "endpoint": "<string>",
  "flow": [
    {
      "path": ["<string>", ...]
    }
  ]
}
```

Each entry in `path` is a node `name`. The sequence follows: Endpoint route → Controller → Service(s).

### Use when

- Starting from an API route and tracing inward to understand which services implement it.
- Auditing which controllers and services are touched by a given HTTP endpoint.
- Mapping a REST API surface to its internal dependency graph.
