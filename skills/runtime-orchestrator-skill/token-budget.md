# Token Budget

Token budgets ensure that reasoning sessions stay within the context window and that prompt-cache prefixes remain effective. These guidelines apply to any skill that consumes the runtime layer.

---

## Per-mode budget guidance

| Mode | Recommended tier load | Typical token footprint |
|---|---|---|
| `query` | L0 + L1 only | Very small — skill prompt + architecture summary |
| `incremental` | L0 + L1 + L2 (filtered) | Small-medium — add snapshot, filtered by layer/language |
| `bootstrap` / `index` | L0 + L1 + L2 (full) + L3 as needed | Medium — full snapshot + active task context |
| Deep multi-file reasoning | L0 + L1 + L2 + selective L3 | Medium-large — load L3 only for files under active examination |

**Filtering L2:** When only one layer or language is relevant (e.g. a frontend-only refactor), load the subset of `snapshot.json` that matches `layer === "frontend"` or the relevant `language` field. A filtered snapshot can be 2–10x smaller than the full snapshot for large polyglot repos.

---

## Graceful-degradation order

When the active context is approaching the budget ceiling, shed tiers in this order:

1. **Drop L3 first.** Task-specific context (inline file content, in-flight scratch) is the most volatile and most expensive tier. Drop it or summarize it before removing anything stable.
2. **Summarize before dropping L2.** If L2 (snapshot) is consuming too much budget, compress it: keep only `relPath`, `layer`, and `language` fields and drop `hash` and `size` for files not under immediate analysis.
3. **Never drop L0 or L1.** The skill system prompt (L0) and architecture summary (L1) are the smallest tiers and are cached-stable. They cost very little and are required for correct skill behavior. Dropping them would produce incorrect outputs.

---

## Degradation sequence (explicit)

```
Full context:       L0 | L1 | L2 (full) | L3
First degradation:  L0 | L1 | L2 (full)        ← drop L3
Second degradation: L0 | L1 | L2 (compressed)  ← summarize L2
Third degradation:  L0 | L1                    ← drop L2 (last resort)
Never:              drop L0 or L1
```

---

## Cache-prefix stability and budget interaction

A side effect of keeping L0 and L1 stable across turns is that the model's KV cache prefix for those tiers is reused without re-computation. This means the effective per-turn cost for L0+L1 is near zero after the first turn in a session. Invest in keeping the L0+L1 prefix unchanged (do not modify SKILL.md mid-session, do not regenerate `architecture.md` during a reasoning session) to maximize cache hit rate.

L2 can be partially cached if the snapshot content is unchanged between turns. L3 is never cached — it changes with every task and should be sized accordingly.
