# Chastiefol — Full-Stack Codebase Intelligence

> A deterministic full-stack code-intelligence graph for LLM reasoning.
> **Not RAG.** Structure over text, relationships over similarity, graph queries over embeddings, correctness over heuristics.

Chastiefol is a plug-and-play monorepo of three Claude Code skills (modeled on the
architecture/usability philosophy of the Excalidraw Diagram Skill) plus the TypeScript
packages they invoke. It scans any repo, builds a **Neo4j** knowledge graph of the
codebase across React/TS/JS/C#/HTML/CSS, and connects the frontend to the backend —
React component → `fetch`/`axios` call → C# endpoint → controller → service.

```
React component  ──REQUESTS_API──▶  C# Endpoint  ──HANDLED_BY──▶  Controller  ──DEPENDS_ON──▶  Service
   OrderList            /api/orders/123          GET api/orders/{id}     OrdersController         OrderService
```

That chain is built deterministically from static analysis and stored in Neo4j, so an
agent can **query the graph instead of grepping files**.

---

## The three skills

| Skill | Role | Entry |
| --- | --- | --- |
| **Runtime Orchestrator** | Foundational "OS layer". Generates a reusable `.runtime/` directory (repo snapshot, architecture summary, prompt-cache boundaries, memory hierarchy, tool routing) that every other skill builds on. | [`skills/runtime-orchestrator-skill/SKILL.md`](skills/runtime-orchestrator-skill/SKILL.md) |
| **Code Graph** | Builds and queries the Neo4j full-stack intelligence graph. Consumes the runtime layer. | [`skills/code-graph-skill/SKILL.md`](skills/code-graph-skill/SKILL.md) |
| **Graph Test Bootstrapper** | One-time skill that makes a consuming agent generate repo-specific tests proving the graph is trustworthy, then switch to graph intelligence. | [`skills/graph-test-bootstrapper-skill/SKILL.md`](skills/graph-test-bootstrapper-skill/SKILL.md) |

The dependency direction is **runtime → code-graph → test-bootstrapper**.

---

## One-line install

To set up the foundational runtime layer in any repo, tell your agent:

> **"Set up the Runtime Orchestrator Skill by following SKILL.md"**

---

## Quick start

Requirements: **Node.js 18+**, **Docker** (for Neo4j).

```bash
# 1. Install and build the workspace
npm install
npm run build

# 2. Bootstrap the runtime OS layer into the target repo (writes .runtime/)
node packages/cli/dist/runtime-cli.js bootstrap .

# 3. Start Neo4j (Neo4j-only backend)
docker compose up -d        # neo4j:5 on bolt://localhost:7687 (neo4j/testpassword)

# 4. Initialize the schema and index the repo into the graph
NEO4J_PASSWORD=testpassword node packages/cli/dist/code-graph-cli.js init .
NEO4J_PASSWORD=testpassword node packages/cli/dist/code-graph-cli.js index .

# 5. Query the graph (JSON-only output)
NEO4J_PASSWORD=testpassword node packages/cli/dist/code-graph-cli.js \
  query . --tool getFrontendToBackendChain --symbol OrderList
```

Example output (the proven cross-layer chain):

```json
{
  "component": "OrderList",
  "chains": [
    { "path": ["OrderList", "GET api/orders/{id}", "OrdersController", "OrderService"] }
  ]
}
```

Neo4j connection is configured via env (`NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`) or a
`.code-graph.json` file in the repo root.

---

## CLI reference

**`runtime`** — generate the `.runtime/` OS layer:

| Command | Purpose |
| --- | --- |
| `runtime bootstrap [path]` | Full bootstrap: snapshot → architecture → cache plan → memory → routing → manifest |
| `runtime init [path]` | Alias of `bootstrap` |
| `runtime snapshot [path]` | Print the repo snapshot JSON |
| `runtime summarize [path]` | Print the architecture summary markdown |
| `runtime cache plan [path]` | Print the 4-tier cache boundary plan |

**`code-graph`** — build and query the Neo4j graph:

| Command | Purpose |
| --- | --- |
| `code-graph init [path]` | Bootstrap runtime if absent + create Neo4j schema (constraints/indexes) |
| `code-graph index [path]` | Scan → extract → resolve cross-layer → load to Neo4j (idempotent) |
| `code-graph watch [path]` | Incremental updates on file change |
| `code-graph query [path] --tool <name> --symbol <s>` | Run a JSON-only tool |
| `code-graph query [path] --cypher <c>` | Run raw Cypher |

### The 6 Claude tools (JSON-only)

`analyzeRepository`, `getDependencies`, `getCallers`, `getImpactAnalysis`,
`getFrontendToBackendChain`, `getApiFlow`. See
[`skills/code-graph-skill/tools/README.md`](skills/code-graph-skill/tools/README.md).

---

## Architecture

```
packages/
  core/        # GraphStore + ExtractorProvider interfaces, shared types, stable uid, logger
  runtime/     # snapshot, architecture summary, cache plan, memory hierarchy, routing, bootstrap
  code-graph/  # scanner, extractors (TSX/C#/HTML/CSS), resolvers, Neo4j client, indexer, 6 tools
  cli/         # `runtime` and `code-graph` executables (commander)
skills/        # the three markdown skills
fixtures/      # sample full-stack repo exercising the React→API→C# chain
docs/          # design spec + implementation plan
```

- **Extractors are pluggable** via an `ExtractorProvider` interface (depends-style).
  Native providers ship for the six spec languages; Java/C++/Ruby could be added as
  droppable providers later.
- **TS/JS/React** are parsed with the TypeScript Compiler API; **C#/HTML/CSS** with
  structural passes (no Roslyn dependency).
- **Idempotent graph**: every node MERGEs on `uid = sha1(layer:kind:path:name)`, so
  re-indexing never duplicates. Labels are additive: `:Node:Service:Backend`.

See [`docs/superpowers/specs/`](docs/superpowers/specs/) for the full design and
[`skills/code-graph-skill/neo4j-schema.md`](skills/code-graph-skill/neo4j-schema.md) for
the schema.

---

## Testing

```bash
npm test                    # unit + integration (live Neo4j test skips without a DB)
```

The live integration test (`packages/code-graph/src/integration.neo4j.test.ts`) indexes
the sample fixture and traces the full React→API→C# chain against a real Neo4j. It runs
when `NEO4J_URI` (or `NEO4J_TEST`) is set and skips cleanly otherwise:

```bash
docker compose up -d
NEO4J_URI=bolt://localhost:7687 NEO4J_PASSWORD=testpassword npm test
```

---

## Design philosophy

This is **not** a retrieval/embedding system. It is a deterministic graph of code
structure and relationships for LLM reasoning. When an agent needs to know what depends
on a service, what an endpoint flows into, or how a component reaches the backend, it
queries graph truth — it does not guess from text similarity.
