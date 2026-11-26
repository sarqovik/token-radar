# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sarqovik/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sarqovik/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**The intelligence layer for pre-token protocol discovery.**

758 protocols. 342 with no token on record. 202 of them ranked by what the snapshot's own figures
imply each one is worth, scored for promise and for risk, and read for the signals that precede a
launch.

```
node main.ts --input input/snapshot.json
```

Writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json`. No network, no
dependencies, no build step. Node ≥22.

---

## What it does

**Ranks 202 protocols** by implied value derived from TVL, growth, age and category — never from a
list of names. All 40 watchlist protocols are covered. 142 of the 202 sit below the $50M floor and are
kept as *early* rows, because a radar that only reports what is already large is not a radar. The
remaining 60 clear the floor.

**Leaves 72 large protocols off the board on purpose.** Of the 342 pre-token protocols, 132 clear the
$50M floor. 72 of those are wrapped, staked, bridged or exchange-issued products — Base Bridge,
Binance staked ETH, Bitfinex, Aster Bridge. Each is a derivative of a token that already trades, so
ranking it would be ranking the underlying twice. The competition rules name this exclusion and the
filter implements it; the 60 that remain are protocols in their own right.

**Scores each row twice.** An Intelligence Score (0–100) from six weighted components, and a Risk
Score (0–100) from four measured factors plus an explicit charge for the five security dimensions the
snapshot cannot answer. A protocol is never called safe because the data is absent.

**Reads the record for launch signals.** Six classes — high momentum, new discovery, ecosystem
growth, unusual activity, high risk, long pre-token — each carrying the evidence line that triggered
it. 60 signals on this snapshot.

**Publishes a plan per protocol.** What to do, what it costs, how long it takes. Every step is
described in terms of the protocol's own mechanics; none of it is a promise of a reward.

---

## The dashboard

Five views behind a hash router, no framework, no network:

| View | What it answers |
|---|---|
| **Overview** | What does the whole board look like? KPI strip, score and risk distributions, category and chain composition, top ranked, latest signals |
| **Rankings** | Which protocol, exactly? Full table, sortable on every column, filtered by category, TVL band and risk |
| **Protocol** | Why is this one here? Identity, six score components with weights, five risk factors plus the unverifiable list, three valuation scenarios with a live recomputation check, the record, the plan, and a plain-language explanation of its rank |
| **Discover** | What changed? The signal feed, filterable by class, each carrying its evidence |
| **Compare** | Which of these two? Two to five protocols side by side, best-in-row marked, unanswerable metrics absent |

Plus a watchlist held in `localStorage` — and the page says so, rather than implying an account that
does not exist.

Open `dashboard/index.html` directly. It reads `data.js` from the same directory.

---

## The honesty rules this code follows

These are not aspirations; each is enforced somewhere in the code and visible on screen.

**No fabricated data.** Every figure traces to the snapshot or to a formula over it. Where the
snapshot is silent, the page prints `UNKNOWN` — five security dimensions on every protocol page, and
any metric that cannot be derived. There is no placeholder, no zero standing in for a missing value,
and no "estimated" number presented as measured.

**No hardcoded names.** No protocol is special-cased anywhere. Remove any row from the snapshot and
the board re-ranks without a code change. The `Why this ranks here` panel exists to make that
checkable: it states which input carried the rank and what the category multiple cost, in sentences
that change when the inputs change.

**No claim of a live feed.** The board is one sealed observation at `as_of`. The dashboard recomputes
implied value from the snapshot on every render and compares it with `board.json`; if the two ever
disagree, the page says so instead of hiding it.

**No prediction dressed as analysis.** A launch signal is a statement about DefiLlama's record at the
snapshot date, worded that way. No launch date is estimated. No token is named. No social data exists
in the snapshot to be misread.

**No implied safety.** The risk engine charges for missing security data rather than ignoring it, and
prints the five unmeasured dimensions as `UNKNOWN`.

---

## Repository

```
main.ts                  entry point: reads the snapshot, writes every artefact
lib/model.ts             ranking, valuation, aggregates, signals
lib/intelligence.ts      scoring, risk, scenarios
vendor/makefun-board.ts  the board contract, vendored
dashboard/               index.html, app.css, app.js — 63,688 bytes total
screenshots/             four images, 1440 wide
input/snapshot.json      the sealed observation
```

Documentation:

- `PROJECT_AUDIT.md` — what the project is, what it can and cannot be, and why
- `IMPLEMENTATION_PLAN.md` — the build plan and the byte budget
- `SCORING_METHODOLOGY.md` — every constant, every formula, worked examples
- `DESIGN_SYSTEM.md` — palette, type, spacing, components, states, responsive rules

---

## The model, in one paragraph

Implied value is `TVL × category multiple × base multiple × growth multiplier × maturity multiplier`.
The category multiple is the part that makes this a model rather than arithmetic: a lending market
with fee flow earns more per dollar of TVL than a curator that hands out receipts, and the multiple
says so. The growth multiplier rewards seven-day TVL change and punishes decline; the maturity
multiplier rewards a long record and penalises protocols under six months old. Three scenarios move
only the two multipliers a reader can argue about. Full derivation, constants and worked examples in
`SCORING_METHODOLOGY.md`.

---

## Scope

One snapshot, one run, one board. No database, no server, no account, no live data. The dashboard is
static by design: it must open from a file and produce the same numbers a judge can verify against
`board.json`.

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
