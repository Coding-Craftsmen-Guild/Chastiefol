# Routing Rules

The routing table in `.runtime/routing/routing-table.json` maps query intent to the cheapest tool or index that can answer it. Following this decision procedure avoids unnecessary raw file reads.

---

## Query-planning decision procedure

Before reading any source file, work through these three questions in order:

1. **Answerable from the snapshot?**
   Read `.runtime/snapshot.json`. If the question is about file existence, layer membership, language stack coverage, or entry-point detection, the snapshot alone is sufficient. Stop here — no file reads needed.

2. **Answerable from a peer skill index?**
   Read `.runtime/memory/index.json` to discover registered skills. If a peer skill (e.g. `code-graph`) has already indexed the relevant relationships (call graphs, API flows, dependency chains), query its index at `.runtime/memory/skills/<name>.json` or via its dedicated tool. Stop here — no raw file reads needed.

3. **Only then read files.**
   If neither the snapshot nor a peer index can answer the question, open the minimal set of files required. Reference them by their `relPath` and `hash` from the snapshot rather than discovering them through directory traversal.

---

## Routing-table intent-to-target mapping

The default routing table produced by bootstrap contains the following rules, applied in order (first match wins):

| Intent label | Regex pattern | Target |
|---|---|---|
| `dependency` | `depend\|caller\|impact\|who calls\|uses ` | `code-graph` |
| `api-flow` | `api\|endpoint\|fetch\|controller\|frontend.?to.?backend` | `code-graph` |
| `architecture` | `architecture\|overview\|structure` | `runtime-architecture` |
| *(fallback)* | *(any other query)* | `file-read` |

**Target semantics:**

- `code-graph` — route to the Code Graph Skill; query the Neo4j graph for structural answers.
- `runtime-architecture` — read `.runtime/architecture.md` directly; no graph or file reads needed.
- `file-read` — fall back to reading individual source files identified via the snapshot.

---

## Extending the routing table

The routing table is a plain JSON file. Additional skills can append rules to the `rules` array using the same `{ intent, pattern, target }` shape. Insert more specific patterns before broader ones — the router returns the first match. The `fallback` field controls the catch-all behavior and defaults to `"file-read"`.
