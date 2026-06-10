---
name: runtime-orchestrator
description: Use to bootstrap and maintain a reusable .runtime/ OS layer (repo snapshot, architecture summary, prompt-cache boundaries, memory hierarchy, tool routing) that other skills (code-graph, docs, refactor, architecture) build on. Bootstrap before any heavy multi-file reasoning.
---

## What this is

The Runtime Orchestrator is the foundational OS layer for all skills in this repository. It scans a target repo once and writes a `.runtime/` directory containing a deterministic file snapshot, an architecture summary, four-tier prompt-cache boundaries, a memory hierarchy for peer-skill coordination, and a tool-routing table. Every downstream skill (code-graph, docs, refactor, architecture) reads from `.runtime/` instead of re-deriving context from raw files, making their prompts cheaper, faster, and structurally consistent. Once bootstrapped, the runtime layer persists across sessions and is only re-generated when file content changes.

---

## Single-instruction install

Tell Claude:

> "Set up the Runtime Orchestrator Skill by following SKILL.md"

Then run bootstrap against your target repository:

```
node packages/cli/dist/runtime-cli.js bootstrap .
```

Replace `.` with the path to any target repository root. The command writes `.runtime/` into that directory and prints a JSON summary of the result.

---

## Bootstrap process

Bootstrap runs the following steps in order:

1. **Detect stacks** — scan source files, classify by extension into layers (`frontend`, `backend`, `shared`), derive language stack list (e.g. `typescript`, `csharp`, `css`).
2. **Snapshot** — hash every source file and write `.runtime/snapshot.json` (relPath, ext, layer, language, hash, size per file; stacks array).
3. **Summarize** — produce a human-readable `.runtime/architecture.md` from the snapshot: stack list, file counts per layer, detected entry points.
4. **Cache plan** — compute content hashes for L1 and L2 boundaries and write `.runtime/cache/cache-boundaries.json` and `.runtime/cache/cache-manifest.json`.
5. **Memory init** — create `.runtime/memory/index.json` (empty skills registry) and `.runtime/memory/project.md` (durable project notes); create the `.runtime/memory/skills/` directory.
6. **Routing init** — write `.runtime/routing/routing-table.json` with intent-pattern-to-target rules.
7. **Write manifest** — write `.runtime/manifest.json` with `contractVersion`, `generatedAt`, `stacks`, and `fileCount` to seal the bootstrap.

**Reuse rule:** if `.runtime/manifest.json` already exists and the SHA-1 hash across all `relPath:hash` pairs in a fresh scan matches the stored L2 `invalidationHash`, skip bootstrap and use the existing `.runtime/`. Otherwise re-run bootstrap in full.

---

## Enforced rules

These rules form the operating contract for every skill that consumes `.runtime/`:

- [ ] Always bootstrap the runtime before any heavy multi-file reasoning session.
- [ ] Plan queries against `.runtime/snapshot.json` and `.runtime/memory/` **before** opening individual source files.
- [ ] Respect cache tier ordering — never inject volatile L3 data into a stable L0–L2 prefix.
- [ ] Stay within the active execution mode's token budget; gracefully degrade by dropping L3 before L2.
- [ ] Prefer snapshot and peer-skill indexes over raw file reads for discovery and scoping.

---

## Generated artifacts

After bootstrap, `.runtime/` contains:

```
.runtime/
├─ manifest.json              # contractVersion, generatedAt, stacks[], fileCount
├─ snapshot.json              # all source files: relPath, ext, layer, language, hash, size; stacks[]
├─ architecture.md            # human-readable stack list, layer file counts, entry points
├─ cache/
│   ├─ cache-boundaries.json  # 4-tier definitions: L0–L3 with stability and invalidationHash
│   └─ cache-manifest.json    # cacheable tiers list and ttlHint
├─ memory/
│   ├─ index.json             # skill registry: contractVersion, skills[]
│   ├─ project.md             # durable project-level notes (human or skill-written)
│   └─ skills/                # per-skill data files (one JSON per registered skill)
└─ routing/
    └─ routing-table.json     # intent regex rules → targets; fallback strategy
```

---

## Reusability contract for other skills

Any skill that builds on the runtime layer must follow this protocol:

1. **Scope work** — read `.runtime/snapshot.json` to enumerate files; use the `stacks`, `layer`, and `language` fields to restrict attention to relevant paths before reading file content.
2. **Discover peers** — read `.runtime/memory/index.json` to list registered peer skills; load their data from `.runtime/memory/skills/<name>.json` to avoid duplicating work already done.
3. **Register self** — after performing its own analysis, write results to `.runtime/memory/skills/<skill-name>.json` and ensure the skill name appears in `index.json`.
4. **Check version** — read `contractVersion` from `.runtime/manifest.json` before consuming artifacts; halt and re-bootstrap if the version is not `"1"` (the current contract).

---

## Companion documentation

| Document | Contents |
|---|---|
| [cache-strategy.md](cache-strategy.md) | 4-tier hierarchy, invalidation logic, how `cache plan` computes boundaries |
| [routing-rules.md](routing-rules.md) | Query-planning decision procedure; intent-to-target routing table |
| [context-compression.md](context-compression.md) | Rules for minimizing token spend via snapshot queries and path references |
| [memory-hierarchy.md](memory-hierarchy.md) | `.runtime/memory/` layout, durable vs ephemeral tiers, peer discovery |
| [execution-modes.md](execution-modes.md) | Four modes (bootstrap / index / incremental / query) with cost and usage guidance |
| [token-budget.md](token-budget.md) | Per-mode budget guidance and graceful-degradation order |
