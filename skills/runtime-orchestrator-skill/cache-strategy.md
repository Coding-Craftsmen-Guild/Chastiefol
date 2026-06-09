# Cache Strategy

The Runtime Orchestrator partitions context into four tiers ordered from most-stable to most-volatile. Placing stable content in earlier tiers lets a Claude session reuse its KV cache prefix across turns and across calls, reducing both latency and cost.

---

## Four-tier hierarchy

| ID | Label | Stability | Invalidation source |
|---|---|---|---|
| L0 | System + skill prompts | most-stable | `"static"` — never changes at runtime |
| L1 | Architecture summary | stable | SHA-1 hash of the detected stacks list |
| L2 | Repo snapshot + graph schema | semi-stable | SHA-1 hash of all `relPath:hash` pairs |
| L3 | Task-specific context | volatile | `"per-task"` — changes every invocation |

`cache-boundaries.json` records these four tiers with their computed `invalidationHash` values. `cache-manifest.json` records which tiers (`L0`, `L1`, `L2`) are eligible for caching and the hint `"until invalidationHash changes"`.

---

## Ordering rule

Always prepend context in stable-to-volatile order: **L0 → L1 → L2 → L3**.

Breaking this order (e.g. inserting a volatile L3 snippet before the L2 snapshot) invalidates the stable prefix and forces the model to recompute the full KV cache from that point forward. Never place volatile material ahead of stable material in a prompt prefix.

---

## How `cache plan` computes boundaries

Run the planner against any repo root:

```
node packages/cli/dist/runtime-cli.js cache plan .
```

The planner:

1. Calls `buildSnapshot` to get the full file list with per-file SHA-1 hashes.
2. Sorts the file entries by `relPath:hash` and hashes the concatenated string to produce the **L2 invalidationHash**.
3. Hashes the sorted stacks array to produce the **L1 invalidationHash**.
4. Assigns `"static"` to L0 and `"per-task"` to L3 — these are constants, not computed.

The resulting `cache-boundaries.json` is written to `.runtime/cache/` by `bootstrap`.

---

## Invalidation rule

A tier becomes stale only when its own `invalidationHash` changes:

- **L0** never changes. It is safe to cache indefinitely.
- **L1** changes only when the detected language stacks change (a new stack is added or removed). Adding individual files within an existing stack does not invalidate L1.
- **L2** changes when any tracked source file is added, removed, or modified (any change to the `relPath:hash` fingerprint set).
- **L3** is per-task and is never cached between tasks.

When re-running bootstrap, compare the freshly computed L2 hash against the stored value in `cache-boundaries.json`. If they match, the existing `.runtime/` is valid and can be reused without re-writing any artifacts.
