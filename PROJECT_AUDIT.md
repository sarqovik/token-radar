# PROJECT_AUDIT.md — Token Radar

Audit of the repository as it stands at tag `v1-radar2-baseline` (commit `0163745`), before the
elite redesign. Everything below is read from the files, not assumed.

## 1. What the project actually is

Token Radar is an entry in make.fun's `token-radar-01` competition, not a standalone SaaS product.
That distinction governs every architectural decision in this repository, because the competition's
gate is a sealed scorer that refuses submissions which violate its shape.

The entry is a **Node 22 program plus a static dashboard**:

| File | Bytes | Role |
|---|---:|---|
| `main.ts` | 4,673 | Entrypoint. Reads the sealed snapshot, builds the board, writes `/output` |
| `lib/model.ts` | 26,403 | Scoring model, board builder, farm-plan derivation, gate self-check |
| `dashboard/index.html` | 458 | The page shell |
| `dashboard/app.css` | 11,543 | Theme |
| `dashboard/app.js` | 29,492 | Renderer: board table, filters, detail drawer |
| `vendor/makefun-board.ts` | 19,788 | Vendored library that writes `dossier.json` (read-only, must not be edited) |
| `screenshots/*.png` | 550,654 | Three images the judge reads |

Dashboard source total: **41,493 bytes**.

## 2. Technology stack, as found

- **Runtime:** Node.js 22 (graded on 22.23.4). `main.ts` runs directly via Node's TypeScript
  stripping; no build step, no transpiler.
- **Dependencies:** none. No `package.json`, no `node_modules`. Standard library only
  (`node:fs`, `node:path`, `node:url`).
- **Frontend:** hand-written HTML, CSS and ES5-flavoured JavaScript. No React, no Next.js, no
  Tailwind, no bundler, no framework of any kind.
- **Database:** none. The sealed snapshot at `/input/snapshot.json` is the only data source and it
  is read-only.
- **Backend:** none. There is no server, no API layer, no authentication, no user accounts.
- **AI integration:** none. No LLM client, no API key, no network access at grade time.

## 3. Hard constraints imposed by the competition gate

These are not preferences. The scorer enforces them and an entry that violates one is listed with a
Valid column of 0 and takes no reward.

| Constraint | Value | Source |
|---|---|---|
| Dashboard file count | at most 400 files | `dashboard_files` |
| Dashboard total size | at most 4 MiB | `dashboard_files` |
| File naming | `[A-Za-z0-9._-]`, 1–128 chars, no leading `.` or `-`, no dot-directories | `dashboard_files` |
| **Network ban** | no `http://` or `https://` in an HTML attribute value, an HTML `<style>` body, an inline `<script>` import, a CSS file, or a JS import/export-from/require/dynamic-import specifier | `dashboard_files` |
| Board rows | 100 to 4,000 | `board_file` |
| Board size | at most 8 MiB | `board_file` |
| Ranks | exactly 1..N, once each | `sorted_by_value` |
| Implied value order | non-increasing as rank ascends | `sorted_by_value` |
| Watchlist coverage | every watchlist slug present | `coverage` |
| Farm steps | 3 to 12 strings per row, each 20–600 chars trimmed | `farm_steps` |
| Screenshots | 3 to 4, each a whole PNG/JPEG, at most 512 KiB, long side ≤1440, short side ≥800 | `screenshots` |
| **Dossier source cap** | **65,536 bytes of dashboard source text** | `dossier_matches` |
| Dossier size | at most 1.5 MiB | `dossier_matches` |
| Dossier identity | byte-for-byte what `buildDossier('/output', {text_max_bytes: 65536})` writes | `dossier_matches` |

The dossier cap is the binding constraint on this redesign. The judge reads the dashboard's source
text out of the dossier. Past 65,536 bytes the text is cut mid-file and the judge reads a partial
source — which directly breaks judging criterion 1, "the screenshots and the code agree."

At the baseline the source is 41,493 bytes, leaving **24,043 bytes** of headroom. Every design
decision below is budgeted against that number.

## 4. Data available, and what it cannot support

The snapshot carries 758 protocols, each with exactly ten fields. Field completeness across the
whole set:

| Field | Non-null | Share | Consequence |
|---|---:|---:|---|
| `tvl_usd` | 758 | 100% | Usable as a core input |
| `category` | 758 | 100% | Usable |
| `chains` | 758 | 100% | Usable |
| `change_7d` | 754 | 99% | Usable, 4 protocols need a null path |
| `listed_at` | 645 | 85% | Usable, 113 need an unknown-age path |
| `symbol` | 416 | 55% | Token-presence signal only |
| `gecko_id` | 158 | 21% | Token-presence signal only |
| `mcap_usd` | 144 | 19% | Token-presence signal only |
| — | — | — | **No 30-day growth, no volume, no user counts, no audit status, no contract addresses, no incident history, no historical series** |

This table is the reason several features in the requested specification cannot be built honestly.
The snapshot has **one observation per protocol at one timestamp** (`as_of: 2026-11-14`). There is no
second observation, so there is no history to chart.

## 5. What works today

- Board construction: watchlist coverage, early-radar expansion, ranking, tie-breaking.
- Category-aware implied valuation with a documented formula.
- Derivative-product filtering (wrapped, staked, bridged, exchange-prefixed).
- Farm-plan derivation from category, chain, TVL and age, with per-chain gas.
- Gate self-check (`boardIssue`) that refuses a malformed board before writing.
- Dashboard: sortable table, search, category/chain/size filters, detail drawer, live-token tab.
- Dossier generation through the vendored library.

## 6. What is incomplete or weak

- The detail view is a modal drawer, not a page. It cannot hold a research dashboard.
- The model exposes one multiplier chain; there is no composite score with named components.
- No risk surface at all — the dashboard never says what it does not know.
- No discovery view: the board ranks, but nothing surfaces *what changed*.
- No comparison view.
- No valuation scenarios (conservative / base / optimistic).
- Navigation is a single scroll. There is no product shell.
- `Cat ×` is an opaque label.
- Typography is a system stack; no display face for headings, no dedicated numeric face.

## 7. What is broken or misleading

- The model card states the formula but not the category table's effect on the ranking, so a reader
  cannot see why a curator ranks below a lending market at equal TVL without reading source.
- Nothing on the page distinguishes "we have no data" from "the data is good". A protocol with a
  missing listing date is silently scored at 365 days.
- The implied value is presented without a scenario band, which reads as more precise than it is.

## 8. Features from the requested specification that cannot be built here

Recorded honestly, with the reason, so the absence is a decision and not an oversight.

| Requested | Cannot be built because |
|---|---|
| PostgreSQL schema with 20 tables | No database exists and none can: the grader runs the program in a container with a sealed input file and a writable output directory |
| REST API `/api/v1/*` with auth, rate limits, pagination | No server runs. The dashboard must render from a bundled `data.js` with no network |
| Live AI Protocol Analyst | No LLM endpoint and no network at grade time. A live call would fail |
| Historical TVL / score / rank charts | The snapshot holds one observation per protocol. Charting a series would require inventing points |
| Per-user watchlists and alert engine | No accounts, no persistence, no scheduler. Watchlist can exist in `localStorage`; alerts cannot fire |
| 30-day growth, user adoption, volume | Not in the snapshot |
| Audit status, contract verification, ownership privileges, exploit history | Not in the snapshot. These must render as UNKNOWN, which is the honest state |
| 12 full pages | Source cap. Twelve pages of real depth exceed 65,536 bytes several times over |

## 9. What replaces each unavailable feature

Every gap gets a truthful substitute rather than a mockup:

- **AI Analyst** → a deterministic **Analyst** that composes an executive summary, supporting
  metrics, bullish and bearish factors, risk notes and citations from the protocol's own record. It
  is labelled as rule-based, not model-generated. Every sentence traces to a field.
- **Risk engine** → a real risk score over the evidence that exists (TVL concentration proxy,
  protocol age, category risk class, missing-data penalties), with every unmeasured dimension
  printed as `UNKNOWN — not in snapshot` rather than assumed safe.
- **Historical charts** → a **snapshot composition** view: the distribution of the board across
  categories, chains, TVL bands and score bands at the one timestamp we have. No fake series.
- **Alerts** → a **signal feed**: the discovery engine's computed signals, each with its evidence,
  shown as a dated list. No push, no scheduler, no pretence of one.
- **Database** → `board.json` (the gate's contract) plus `data.js` (the page's dataset), both written
  by `main.ts` from one in-memory model.

## 10. Reuse decisions

| Keep as is | Refactor | Build new |
|---|---|---|
| `vendor/makefun-board.ts` (must not change) | `lib/model.ts` — extend with score components, risk, scenarios, signals | `dashboard/` product shell and five views |
| `main.ts` output contract | `dashboard/app.js` — replace renderer | Design tokens and component layer |
| `board.json` row shape (gate contract) | `dashboard/app.css` — replace theme | Analyst and explanation engines |
| Snapshot parsing and validation | Farm-plan wording | Gate self-check extended to the new fields |

## 11. Risks to the entry, ranked

1. **Source cap overrun.** Mitigation: build the design system as tokens, keep the renderer one
   file, measure bytes after every view and stop adding views when the budget is spent.
2. **Gate regression.** Mitigation: run `makefun check` after each phase; `boardIssue` already
   refuses a bad board locally.
3. **Screenshot drift from code.** Mitigation: screenshots are captured from the built output, never
   from a mockup, and the dossier is regenerated from the same run.
4. **Claiming data the snapshot does not hold.** Mitigation: the UNKNOWN discipline in §9, enforced
   in the renderer.

## 12. Baseline measurements

```
dashboard source        41,493 bytes   (cap 65,536 — 24,043 free)
board rows              202
watchlist coverage      40 / 40
screenshots             3 × 1440×1000, 166–218 KB each
gate                    pass ×4, FAIL transcripts_present (expected, not yet bundled)
commits                 373a75c baseline → e213386 model radar-2 → 0163745 dashboard
```
