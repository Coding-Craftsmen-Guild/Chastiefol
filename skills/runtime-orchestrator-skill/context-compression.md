# Context Compression

Every token sent in context has a cost. These rules keep prompt size minimal without losing analytical accuracy.

---

## Core rules

**Prefer snapshot and graph queries over raw file reads.**
Before reading a file, check whether `.runtime/snapshot.json` already answers the question (layer, language, hash, size). If a peer skill's index covers the structural relationship, query it. Open individual files only when their actual content is required.

**Summarize then drop.**
When file content must be read for analysis, extract the relevant facts into a compact summary (a function signature, a type definition, a route mapping) and drop the raw file content from context. Only the derived summary travels forward in the prompt.

**Reference files by path and hash, not by inlined content.**
When pointing other parts of a prompt at a file, use its `relPath` and `hash` from the snapshot rather than quoting the file body. A downstream step can retrieve the file if it needs it; the reference alone costs a few tokens instead of thousands.

**Load only the cache tiers the task needs.**
A read-only query may need only L0 + L1 (system prompts + architecture summary). A dependency-tracing task may need L0 + L1 + L2 (add the snapshot). Only tasks that require live file content or in-flight reasoning state should load L3. Loading all four tiers for every task is wasteful and increases cache-miss probability.

---

## Summary of what lives in each tier (context-loading perspective)

| Tier | What to include | When to load |
|---|---|---|
| L0 | Skill system prompt, SKILL.md rules | Every session |
| L1 | `architecture.md` text | Any task involving structure or navigation |
| L2 | `snapshot.json` (or a filtered subset by layer/language) | Any task involving file discovery or scoping |
| L3 | Inline file content, active diffs, task-specific scratch | Only when direct file content is required |

---

## Anti-patterns to avoid

- Do not inline full file content when a path reference suffices.
- Do not load the entire snapshot when only files of one layer or language are relevant — filter by `layer` or `language` fields first.
- Do not carry the same file content across multiple turns; re-fetch at the turn it is needed and drop it afterward.
- Do not duplicate data that a peer skill has already indexed — read from `.runtime/memory/skills/<name>.json` instead.
