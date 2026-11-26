# SCORING_METHODOLOGY.md

Three separate systems score a protocol: an Intelligence Score (how promising), a Risk Score (how
dangerous), and a Token Launch Signal (what the record shows about a token). They are deliberately
independent. A protocol can score high on intelligence and high on risk at the same time, and the
dashboard shows both without reconciling them into one number.

Every input is one of the snapshot's ten fields. No protocol name is special-cased anywhere in this
codebase, and no external list is consulted.

---

## A. Intelligence Score (0–100, higher is better)

### Components

| Component | Weight | Input | Normalization |
|---|---:|---|---|
| Liquidity depth | 20 | `tvl_usd` | log₁₀ scale, $5M → 0, $10B → 100 |
| Growth momentum | 20 | `change_7d` | linear, −40% → 0, +60% → 100 |
| Category quality | 15 | `category` | the category multiple mapped 0.65 → 0, 1.35 → 100 |
| Protocol longevity | 15 | `listed_at` | 0 days → 0, 1,095 days → 100 |
| Ecosystem breadth | 15 | `chains` | 1 chain → 25, 5+ chains → 100 |
| Data completeness | 15 | field presence | share of the ten fields populated × 100 |

### Why a log scale for liquidity

TVL across this snapshot spans $5M to $13.8B — nearly four orders of magnitude. On a linear scale,
every protocol under $1B would collapse into the bottom fifth of the component and the term would
carry almost no information. A log scale asks the question that matters: *how many orders of
magnitude of capital has this protocol attracted?*

### Missing inputs

A component whose input is absent is **excluded**, and its weight is redistributed proportionally
across the components that remain. It is never scored at a default, because a default is a fabricated
observation.

Concretely: if `change_7d` is null, the growth component is dropped and the remaining five weights
(20+15+15+15+15 = 80) are rescaled to sum to 100. The page prints the excluded component's name and
the redistributed weight, so a reader can see exactly what happened.

Only 4 of 758 protocols lack `change_7d` and 113 lack `listed_at`, so exclusion is rare and visible.

### Formula

```
S = Σ (wᵢ × sᵢ) / Σ wᵢ      for components with a measured input
```

where `wᵢ` is the component weight and `sᵢ` is its normalized 0–100 score.

### Worked example — Steakhouse Financial, rank 1

| Component | Score | Weight | Points | Note |
|---|---:|---:|---:|---|
| Liquidity depth | 83.0 | 20% | 16.6 | $2.75B TVL |
| Growth momentum | 37.8 | 20% | 7.6 | −2.19% over 7 days |
| Category quality | 14.3 | 15% | 2.1 | Risk Curators ×0.75 |
| Protocol longevity | 49.6 | 15% | 7.4 | 543 days |
| Ecosystem breadth | 100.0 | 15% | 15.0 | 11 chains |
| Data completeness | 70.0 | 15% | 10.5 | 7 of 10 fields |
| **Total** | | **100%** | **59.2** | |

Note what the score is saying: this protocol has enormous liquidity and excellent chain breadth, but
its category multiplier is low and its momentum is flat. 59.2 is a fair reading of that mix.

---

## B. Risk Score (0–100, higher is riskier)

### Factors

| Factor | Max points | Basis |
|---|---:|---|
| Thin liquidity | 20 | TVL under $10M, scaled linearly |
| Short track record | 15 | under 180 days, scaled; 8 if no listing date |
| Structural category risk | 15 | bridge 15, curator/allocator 12, RWA 8, other 4 |
| Negative momentum | 15 | decline beyond −20%, scaled to −60% |
| **Unverifiable security posture** | **15** | flat charge: the snapshot carries no security data |

### Bands

| Score | Level |
|---:|---|
| 0–20 | Low |
| 21–40 | Moderate |
| 41–60 | Elevated |
| 61–80 | High |
| 81–100 | Critical |

### The unverifiable charge, and why it is 15

The snapshot carries no audit status, no contract verification, no ownership or admin privileges, no
proxy/upgradeability information, and no exploit history. Five of the most important risk dimensions
are simply absent.

The product has two honest options: omit them and imply the protocol is fine, or charge for the gap.
It charges. A protocol is never marked low-risk because nobody looked.

The charge started at 25. At 25, 38% of the board fell into the Critical band — a score that puts
more than a third of its subjects in the worst bucket has stopped discriminating and therefore
stopped informing. At 15, a protocol with strong TVL, a long record and positive momentum lands in
Moderate, which is the truthful reading: *we do not know its security posture, and that is a
moderate concern, not a critical one.*

The five unmeasured dimensions are printed on every protocol page as `UNKNOWN — not in snapshot`,
under a heading that says they are not verifiable. That list is generated from the same code that
applies the charge, so the two cannot drift apart.

---

## C. Token Launch Signal

The snapshot supports exactly two observations about a token:

1. **No token recorded while TVL is at or above the floor.** The protocol is large enough to matter
   and DefiLlama's record shows no market cap, no CoinGecko id and no symbol.
2. **No token recorded while the protocol has run a long time.** Two years or more with no token on
   record is a different kind of fact from two months.

Both are statements about **DefiLlama's record at the snapshot date**, and the page says so in those
words. Neither is a prediction. The dashboard never estimates a launch date, never names a probable
token, and never treats a social-media rumour as evidence — the snapshot contains no social data at
all.

---

## D. Discovery signals

Six classes, each derived from an observable difference:

| Signal | Trigger | Severity |
|---|---|---|
| High momentum | 7-day TVL rise ≥25% on ≥$5M TVL | strong ≥100% and above floor; watch ≥50%; else info |
| New discovery | listed ≤120 days with ≥$20M TVL | strong if ≤60 days and ≥$100M; watch if ≤90 days |
| Ecosystem growth | deployed on ≥5 chains | strong ≥20 chains; watch ≥10; else info |
| Unusual activity | \|7-day change\| ≥50% on ≥$20M TVL | strong ≥100%; else watch |
| High risk | risk score ≥61 | strong ≥81; else watch |
| Long pre-token | ≥730 days with no token, above floor | watch ≥1,460 days; else info |

The TVL bar for momentum is $5M, not the $50M watchlist floor, deliberately: a small protocol that
triples is exactly the early signal a radar exists to surface. The evidence line states which floor
applies so the reader is not misled about the protocol's size.

Signals are sampled proportionally across severities (18 strong, 24 watch, 18 info) so the feed shows
a real mix rather than sixty strong signals and nothing else.

---

## E. Implied valuation

```
implied = round( TVL × Mc × Mb × Mg × Mm )
```

| Term | Meaning |
|---|---|
| `Mc` | Category multiple, 0.65–1.35, matched longest-key-first against the category string |
| `Mb` | Base multiple, 0.25 |
| `Mg` | Growth multiplier = 1 + clamp(change_7d, −60, 120)/100 × 0.5 |
| `Mm` | Maturity multiplier = 0.55 + min(age, 1095)/1095 × 0.45, minus 0.15 if age < 180 days |

Three scenarios move only the two multipliers a reader can argue about:

| Scenario | Category | Growth |
|---|---|---|
| Conservative | ×0.85 | clamped to [−60, +20] |
| Base | as computed | as computed |
| Optimistic | ×1.15 | clamped to [0, +120] |

The result is capped at $100T so one outlier cannot flatten the board into a single value.

**This is a model estimate.** It is not a market capitalization, not a token price, and not a
forecast. The page labels it as such wherever it appears, and the protocol page recomputes it live
from the snapshot figures so a stale board is visible rather than silent.

---

## F. Versioning

| Version | Change |
|---|---|
| radar-1 | Starter: TVL × base × growth × maturity, no category term |
| radar-2 | Category multiple, young-protocol penalty, derivative-product filter, value cap |
| radar-2 + intelligence | Composite score, risk engine, scenarios, discovery signals |

The model version is printed in the sidebar and on every protocol page. A change to any constant in
this document requires a version bump, because a reader comparing two snapshots must be able to tell
whether the number moved or the model did.
