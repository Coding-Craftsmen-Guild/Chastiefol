# Execution Modes

The Runtime Orchestrator is invoked in one of four modes depending on what the session needs to accomplish. Choosing the right mode avoids unnecessary token spend and filesystem writes.

---

## Mode table

| Mode | CLI command | Cost | When to use |
|---|---|---|---|
| `bootstrap` | `node packages/cli/dist/runtime-cli.js bootstrap [path]` | Medium (one-time) | First run against a repo, or after significant structural changes |
| `index` | *(full bootstrap re-run)* | High | Rebuilding from scratch after large refactors or dependency changes |
| `incremental` | *(check L2 hash, re-bootstrap if changed)* | Low | Watch-mode or CI: re-bootstrap only when the snapshot hash changes |
| `query` | `snapshot`, `summarize`, `cache plan` sub-commands | Very low | Read-only inspection of an already-bootstrapped `.runtime/` |

---

## Mode details

### bootstrap (one-time setup)

Run `bootstrap` the first time the runtime is applied to a repo, or whenever you want a guaranteed-fresh `.runtime/` regardless of what is currently on disk. This is the standard install path described in SKILL.md. Output: all `.runtime/` artifacts written to disk.

### index (heavy rebuild)

A full bootstrap re-run. Use this after a major refactor that invalidates many files simultaneously, or when the memory layer needs to be cleared and rebuilt. Functionally identical to `bootstrap` but the intent is a deliberate heavy re-index rather than a first-time setup. Cost is proportional to the number of source files in the repo.

### incremental (watch / cheap update)

Before starting a session, compute the current L2 snapshot hash and compare it to the `invalidationHash` stored in `.runtime/cache/cache-boundaries.json`. If the hash is unchanged, skip re-bootstrap entirely and load the existing `.runtime/` artifacts. If the hash has changed (files were added, removed, or modified), re-run `bootstrap` to refresh. This is the mode appropriate for CI pipelines and editor-integrated session start-up.

Implementation sketch:
```
node packages/cli/dist/runtime-cli.js cache plan . | jq '.tiers[] | select(.id=="L2") | .invalidationHash'
# compare to value in .runtime/cache/cache-boundaries.json
# if equal: skip; if different: bootstrap
```

### query (read-only, cheapest)

Use the individual sub-commands to read existing artifacts without writing anything:

- `snapshot [path]` — print the full snapshot JSON to stdout.
- `summarize [path]` — print the architecture summary to stdout.
- `cache plan [path]` — print the computed cache-boundary tiers to stdout.

These commands re-derive output from source files on every call but do not touch `.runtime/`. Use them for inspection, debugging, or piping into other tools.

---

## Cost guidance

Bootstrap and index modes do filesystem I/O proportional to file count and should be run once per session start, not on every tool call. Query mode is safe to call repeatedly within a session. Incremental mode is the recommended default for any automated or repeated session start-up flow.
