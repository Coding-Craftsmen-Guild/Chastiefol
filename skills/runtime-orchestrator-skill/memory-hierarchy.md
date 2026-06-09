# Memory Hierarchy

`.runtime/memory/` provides a lightweight, filesystem-backed memory store that persists across sessions and allows peer skills to discover each other's outputs without re-deriving them.

---

## Directory layout

```
.runtime/memory/
├─ index.json        # skill registry
├─ project.md        # durable project-level notes
└─ skills/
    ├─ code-graph.json         # written by the Code Graph Skill after indexing
    ├─ <other-skill>.json      # written by any skill that registers itself
    └─ ...
```

---

## Durable tier: `project.md`

`project.md` is a free-form Markdown file for project-level notes that should survive across bootstrap cycles. The runtime creates it with a `# Project memory` header on first bootstrap and never overwrites it on subsequent runs. Humans or skills may append notes to it. Treat its contents as long-lived context safe to load in L1 or L2.

---

## Ephemeral tier: `skills/`

Each skill that performs substantive analysis writes a JSON file under `skills/` named after itself. The runtime creates the `skills/` directory on bootstrap but writes no skill files — that is the responsibility of each individual skill. Skill files are considered semi-stable (on the same level as L2): they are valid until a new bootstrap with changed content hashes supersedes them.

---

## The index: `index.json`

`index.json` is the central registry. Its structure is:

```json
{
  "contractVersion": "1",
  "skills": ["code-graph", "..."]
}
```

- `contractVersion` matches the value in `manifest.json`. A skill should verify these match before trusting the index.
- `skills` is a sorted list of skill names that have registered data under `skills/`.

Bootstrap initializes `index.json` with an empty `skills` array if the file does not yet exist. It does not overwrite an existing `index.json`, so registered skill names survive incremental re-bootstraps.

---

## Peer-skill discovery protocol

A skill that wants to consume another skill's output follows this procedure:

1. Read `.runtime/memory/index.json`.
2. Check whether the desired skill name appears in `skills[]`.
3. If present, read `.runtime/memory/skills/<name>.json` for its cached output.
4. If absent, either run that skill first or proceed without its data and note the dependency gap.

A skill that produces output for others follows this procedure:

1. Write analysis results to `.runtime/memory/skills/<own-name>.json`.
2. Ensure own name is present in `index.json` (the `MemoryStore.registerSkill` API handles both steps atomically).

This two-file protocol (index + per-skill JSON) keeps peer discovery O(1) and avoids directory scanning.
