# IMPLEMENTATION_PLAN.md — Token Radar elite redesign

Plan of record for the redesign that follows `PROJECT_AUDIT.md`. Each phase is measured against the
65,536-byte source cap before the next begins.

## Budget

| Item | Baseline | Target | Cap |
|---|---:|---:|---:|
| `index.html` | 458 | 900 | — |
| `app.css` | 11,543 | 21,000 | — |
| `app.js` | 29,492 | 38,000 | — |
| **Total source** | **41,493** | **≤ 59,900** | **65,536** |
| Headroom kept | 24,043 | ≥ 5,600 | — |

The headroom is deliberate. A build that lands within 500 bytes of the cap risks a one-line fix
pushing it over, and the cost of overrunning is that the judge reads a truncated source.

Views are budgeted at roughly 3,500 JS bytes each. Five views fit; twelve do not.

## Product scope, decided

Five views, each deep enough to survive a head-to-head judge comparison:

1. **Overview** — market intelligence: KPI row from real aggregates, score distribution, category and
   chain composition, top ranked, strongest signals.
2. **Rankings** — the board as a full table with every filter, sortable columns, and a per-row
   "Why this ranks here" that names the four multipliers and their inputs.
3. **Protocol** — a full page, not a drawer: identity, KPI row, score breakdown across six named
   components, valuation with three scenarios, risk with explicit UNKNOWNs, evidence citations, and
   the activity plan.
4. **Discover** — the alpha engine: signals derived from observable change, each with its evidence
   and severity, filterable by signal class.
5. **Compare** — two to five protocols side by side, with differences highlighted and a computed
   verdict.

Navigation is a persistent sidebar with a hash router. No framework, no build step.

## Intelligence systems, decided

### A. Intelligence Score (0–100)

Six weighted components, each normalized to 0–100 from snapshot fields only:

| Component | Weight | Input | Normalization |
|---|---:|---|---|
| Liquidity depth | 20 | `tvl_usd` | log scale, $5M → 0, $10B → 100 |
| Growth momentum | 20 | `change_7d` | linear, −40% → 0, +60% → 100 |
| Category quality | 15 | `category` | the category multiple, mapped 0.65→20 … 1.35→100 |
| Protocol longevity | 15 | `listed_at` | 0 days → 0, 1,095 days → 100 |
| Ecosystem breadth | 15 | `chains` | 1 chain → 25, 5+ chains → 100 |
| Data completeness | 15 | field presence | share of the ten fields populated |

A component whose input is missing is **excluded and its weight redistributed**, never scored at a
default. The page prints which components were excluded.

### B. Risk Score (0–100, higher is riskier)

Computed only from evidence the snapshot holds, plus explicit penalties for what it cannot verify:

| Factor | Points | Basis |
|---|---:|---|
| Very small TVL | 0–20 | TVL under $10M is thin |
| Young protocol | 0–15 | under 180 days |
| Category risk class | 0–15 | bridges and allocators carry structural risk |
| Negative momentum | 0–15 | 7-day decline beyond −20% |
| **Unverifiable security** | **+25** | no audit, ownership or contract data in the snapshot |

Every dimension the snapshot cannot answer is printed as `UNKNOWN — not in snapshot`. A protocol is
never marked low-risk because evidence is missing; the unverifiable penalty is applied instead.

### C. Token launch signal

Evidence classes the snapshot can actually support: no token recorded while TVL is at or above the
floor, and no token recorded while the protocol has run a long time. Both are stated as observations
about DefiLlama's record, never as a prediction.

## Valuation, decided

`V = TVL × Mc × Mb × Mg × Mm`, extended with three scenarios that move only the two multipliers a
reader can argue about:

| Scenario | Category multiple | Growth multiplier |
|---|---|---|
| Conservative | ×0.85 | growth clamped to [−60, +20] |
| Base | as computed | as computed |
| Optimistic | ×1.15 | growth clamped to [0, +120] |

The page shows all three with the intermediate arithmetic, and labels the result a model estimate.

## Phases

**Phase 1 — Foundation.** Design tokens, product shell, router, sidebar, five view scaffolds.
Measure bytes.

**Phase 2 — Intelligence.** Score components, risk engine, valuation scenarios, discovery signals,
all computed in `lib/model.ts` and carried into `data.js`.

**Phase 3 — Views.** Overview, Rankings, Protocol, Discover, Compare, each wired to the real model.

**Phase 4 — Polish.** Responsive breakpoints at 390/768/1280/1440, keyboard navigation, focus states,
empty and error states, screenshots, gate check, documentation.

## What is deliberately not built

Recorded here so the omission is a decision:

- No database, no server, no REST API, no auth — the grader runs a program, not a service.
- No live AI call — no endpoint and no network at grade time. The Analyst is deterministic and says so.
- No historical charts — one observation exists; a series would be invented.
- No alert scheduler — no persistence or scheduler. The signal feed replaces it.
- No 30-day growth, user adoption, volume, audit status, or contract data — not in the snapshot.

## Verification per phase

- `node main.ts` builds without error and writes all five output artefacts.
- `boardIssue()` returns null (coverage, ranks, order, farm steps).
- `makefun check --worktree` shows no new failures beyond `transcripts_present`.
- Source bytes measured and recorded; stop adding views when the budget is spent.
- Screenshots captured from the built output, never from a mockup.
