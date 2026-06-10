# Cypher Cookbook

Four complete workflows covering the most common code-intelligence queries. Each workflow shows the CLI command to run and the equivalent raw Cypher for use in Neo4j Browser or direct driver calls.

---

## Workflow 1: Index a repository

### CLI

```bash
# Start Neo4j
docker compose up -d

# Create schema (idempotent)
node packages/cli/dist/code-graph-cli.js init .

# Extract and load all nodes and edges
node packages/cli/dist/code-graph-cli.js index .
```

### Verify the graph is populated

```cypher
MATCH (n:Node)
RETURN labels(n) AS labels, count(n) AS count
ORDER BY count DESC
```

---

## Workflow 2: Trace React component → API → C# controller → services

### CLI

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

### Equivalent raw Cypher

```cypher
MATCH p = (c:Component {name: $c})
  -[:REQUESTS_API]->(:Endpoint)
  -[:HANDLED_BY]->(:Controller)
  -[:DEPENDS_ON*1..3]->(:Service)
RETURN [n IN nodes(p) | n.name] AS path
```

**Parameters:** `{ "c": "OrderList" }`

The `DEPENDS_ON*1..3` variable-length segment traverses transitive service dependencies up to three hops, covering patterns where a controller depends on a facade service that in turn depends on a repository service.

---

## Workflow 3: Impact analysis (blast radius of a change)

### CLI

```bash
node packages/cli/dist/code-graph-cli.js query . --tool getImpactAnalysis --symbol OrderService
```

### Equivalent raw Cypher

```cypher
MATCH p = (caller)-[:CALLS|DEPENDS_ON|IMPORTS|RENDERS|REQUESTS_API*1..5]->(target:Node {name: $symbol})
RETURN DISTINCT caller.name AS affectedNode,
       caller.kind       AS kind,
       caller.path       AS path,
       length(p)         AS hops
ORDER BY hops ASC, affectedNode ASC
```

**Parameters:** `{ "symbol": "OrderService" }`

Every node that transitively reaches `OrderService` via any combination of inbound `CALLS`, `DEPENDS_ON`, `IMPORTS`, `RENDERS`, or `REQUESTS_API` edges is returned, along with its hop distance. Nodes closer to the surface (low `hops`) are the most immediately affected by a change.

---

## Workflow 4: Find dead code (unreferenced functions and components)

No CLI tool covers this case. Run the raw Cypher directly.

### Raw Cypher

```cypher
MATCH (n:Node)
WHERE (n:Function OR n:Component)
  AND NOT ()-[:CALLS|RENDERS|IMPORTS|REQUESTS_API]->(n)
RETURN n.name, n.path
```

This returns every `Function` and `Component` node that has no inbound `CALLS`, `RENDERS`, `IMPORTS`, or `REQUESTS_API` edge. These are candidates for dead code.

**Note:** `CALLS` and `RENDERS` are now real edges (produced by the TSX and C# extractors), so this query reflects actual static call and render relationships — not just the cross-layer chain.

**Caveats:**
- Entry-point components (app roots, route targets) will appear here because nothing in the graph renders them — exclude them by name or path if needed.
- Dynamic dispatch (string-keyed calls, runtime reflection) cannot be detected by the static extractor and will cause false positives.
- External consumers that are not part of the indexed repository will not appear as callers.

---

## Workflow 5: Render tree (component hierarchy)

No CLI tool covers this case. Run the raw Cypher directly.

### Raw Cypher

```cypher
MATCH p = (c:Component)-[:RENDERS*1..]->(d:Component)
RETURN [n IN nodes(p) | n.name] AS tree
```

This traverses all `RENDERS` edges transitively from any root component and returns each render path as a name list. To start from a specific component, add `{name: $root}` to the first node.

---

## Running raw Cypher via the CLI

Any Cypher query can be run directly:

```bash
node packages/cli/dist/code-graph-cli.js query . --cypher "MATCH (n:Node) RETURN labels(n), count(n)"
```

Output is JSON. This is the escape hatch for queries not covered by the six built-in tools.
