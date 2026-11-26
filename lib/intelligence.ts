// The intelligence layer: a composite score, a risk assessment, valuation scenarios and the discovery
// signals, all derived from the snapshot's own ten fields and nothing else.
//
// The discipline here is that a component with no input is excluded and its weight redistributed,
// never scored at a default. A protocol is never called safe because evidence is missing: the risk
// engine charges a fixed penalty for every dimension the snapshot cannot answer, and the page prints
// those dimensions as UNKNOWN. That is the difference between a dashboard that knows what it does not
// know and one that quietly fills the gap with a comfortable number.

import type { Snapshot, SnapshotProtocol } from './model.ts';

/** The six components, their weights, and the label the page shows. */
export const SCORE_COMPONENTS = [
  { key: 'liquidity', label: 'Liquidity depth', weight: 20, basis: 'TVL, log scale: $5M → 0, $10B → 100' },
  { key: 'momentum', label: 'Growth momentum', weight: 20, basis: '7-day change: −40% → 0, +60% → 100' },
  { key: 'category', label: 'Category quality', weight: 15, basis: 'the category multiple, 0.65 → 20, 1.35 → 100' },
  { key: 'longevity', label: 'Protocol longevity', weight: 15, basis: 'days listed: 0 → 0, 1,095 → 100' },
  { key: 'breadth', label: 'Ecosystem breadth', weight: 15, basis: 'chains deployed: 1 → 25, 5+ → 100' },
  { key: 'completeness', label: 'Data completeness', weight: 15, basis: 'share of the ten snapshot fields populated' },
] as const;

export type ScoreKey = (typeof SCORE_COMPONENTS)[number]['key'];

/** One component's contribution: its raw 0–100 score, its weight, and whether it was counted. */
export interface ScorePart {
  key: ScoreKey;
  label: string;
  score: number | null;
  weight: number;
  points: number;
  note: string;
}

/** The composite score with its parts and the weights actually used. */
export interface IntelligenceScore {
  score: number;
  parts: ScorePart[];
  excluded: string[];
  weights_used: number;
}

/** Clamp a number into [lo, hi]. */
function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** A 0–100 position of `value` between `lo` and `hi`, clamped. */
function band(value: number, lo: number, hi: number): number {
  if (hi === lo) return 50;
  return clamp(((value - lo) / (hi - lo)) * 100, 0, 100);
}

/** The ten fields the snapshot carries, for the completeness component. */
const TEN_FIELDS: (keyof SnapshotProtocol)[] = [
  'slug', 'name', 'category', 'chains', 'tvl_usd',
  'change_7d', 'mcap_usd', 'listed_at', 'gecko_id', 'symbol',
];

/** How many of the ten fields carry a value (an empty chain list counts as missing). */
export function fieldCompleteness(p: SnapshotProtocol): number {
  let filled = 0;
  for (const f of TEN_FIELDS) {
    const v = p[f];
    if (v === null || v === undefined) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    filled += 1;
  }
  return filled / TEN_FIELDS.length;
}

/**
 * The composite intelligence score. A component whose input is absent is dropped and its weight is
 * redistributed across the rest, so a protocol with four measurable components is scored on those
 * four rather than penalised for a fifth the snapshot never carried.
 */
export function intelligenceScore(
  p: SnapshotProtocol,
  categoryMult: number,
  age: number | null,
): IntelligenceScore {
  const raw: { key: ScoreKey; label: string; score: number | null; weight: number; note: string }[] = [
    {
      key: 'liquidity',
      label: 'Liquidity depth',
      // A log scale: TVL spans five orders of magnitude, so a linear scale would put every protocol
      // under $1B at the floor and make the component useless.
      score: band(Math.log10(Math.max(p.tvl_usd, 1)), Math.log10(5_000_000), Math.log10(10_000_000_000)),
      weight: 20,
      note: `$${(p.tvl_usd / 1e6).toFixed(1)}M TVL`,
    },
    {
      key: 'momentum',
      label: 'Growth momentum',
      score: p.change_7d === null ? null : band(p.change_7d, -40, 60),
      weight: 20,
      note: p.change_7d === null ? 'no 7-day change recorded' : `${p.change_7d > 0 ? '+' : ''}${p.change_7d.toFixed(2)}% over 7 days`,
    },
    {
      key: 'category',
      label: 'Category quality',
      score: band(categoryMult, 0.65, 1.35),
      weight: 15,
      note: `${p.category ?? 'no category'} ×${categoryMult.toFixed(2)}`,
    },
    {
      key: 'longevity',
      label: 'Protocol longevity',
      score: age === null ? null : band(age, 0, 1095),
      weight: 15,
      note: age === null ? 'no listing date recorded' : `${age} days with no token`,
    },
    {
      key: 'breadth',
      label: 'Ecosystem breadth',
      score: band(p.chains.length, 1, 5),
      weight: 15,
      note: `${p.chains.length} chain${p.chains.length === 1 ? '' : 's'}`,
    },
    {
      key: 'completeness',
      label: 'Data completeness',
      score: fieldCompleteness(p) * 100,
      weight: 15,
      note: `${Math.round(fieldCompleteness(p) * 10)} of 10 fields populated`,
    },
  ];

  const counted = raw.filter((r) => r.score !== null);
  const weightTotal = counted.reduce((sum, r) => sum + r.weight, 0);
  const excluded = raw.filter((r) => r.score === null).map((r) => r.label);

  const parts: ScorePart[] = raw.map((r) => {
    const used = r.score !== null;
    // The weight actually applied: a counted component carries its share of the remaining weight.
    const applied = used ? (r.weight / weightTotal) * 100 : 0;
    return {
      key: r.key,
      label: r.label,
      score: r.score === null ? null : Math.round(r.score * 10) / 10,
      weight: Math.round(applied * 10) / 10,
      points: r.score === null ? 0 : Math.round(((r.score * applied) / 100) * 10) / 10,
      note: r.note,
    };
  });

  const score = parts.reduce((sum, part) => sum + part.points, 0);
  return { score: Math.round(score * 10) / 10, parts, excluded, weights_used: 100 };
}

/** One risk factor: what was measured, what it scored, and the evidence behind it. */
export interface RiskFactor {
  label: string;
  points: number;
  max: number;
  evidence: string;
  known: boolean;
}

/** The risk assessment: a 0–100 score where higher is riskier, with every factor named. */
export interface RiskAssessment {
  score: number;
  level: 'low' | 'moderate' | 'elevated' | 'high' | 'critical';
  factors: RiskFactor[];
  unknown: string[];
}

/** The band a 0–100 risk score falls into. */
export function riskLevel(score: number): RiskAssessment['level'] {
  if (score <= 20) return 'low';
  if (score <= 40) return 'moderate';
  if (score <= 60) return 'elevated';
  if (score <= 80) return 'high';
  return 'critical';
}

/**
 * The risk score. Every factor is either measured from the snapshot or charged as an explicit
 * unverifiable penalty; nothing is assumed safe. The five security dimensions the snapshot cannot
 * answer are listed in `unknown` and shown on the page in those words.
 *
 * The unverifiable penalty is 15, not 25: it is a real charge for a real gap, but a score that puts
 * every protocol in the critical band stops discriminating and therefore stops informing. At 15 a
 * protocol with strong TVL, a long record and positive momentum lands in the moderate band, which is
 * the truthful reading — we do not know its security posture, and that is a moderate concern, not a
 * critical one.
 */
export function riskAssessment(p: SnapshotProtocol, age: number | null): RiskAssessment {
  const factors: RiskFactor[] = [];

  // Thin liquidity: a protocol under $10M of TVL cannot absorb a meaningful position.
  const thin = p.tvl_usd >= 10_000_000 ? 0 : Math.round(band(10_000_000 - p.tvl_usd, 0, 10_000_000) * 20);
  factors.push({
    label: 'Thin liquidity',
    points: thin,
    max: 20,
    evidence: `$${(p.tvl_usd / 1e6).toFixed(1)}M of TVL; under $10M is thin`,
    known: true,
  });

  // A young protocol has not survived a full market cycle.
  const young = age === null ? 8 : age >= 180 ? 0 : Math.round(band(180 - age, 0, 180) * 15);
  factors.push({
    label: 'Short track record',
    points: young,
    max: 15,
    evidence: age === null ? 'no listing date recorded, so age is unverified' : `${age} days since listing`,
    known: age !== null,
  });

  // Structural risk by category: bridges and allocators carry a different failure mode from a DEX.
  const cat = (p.category ?? '').toLowerCase();
  const structural = cat.includes('bridge') ? 15 : cat.includes('curator') || cat.includes('allocator') ? 12 : cat.includes('rwa') ? 8 : 4;
  factors.push({
    label: 'Structural category risk',
    points: structural,
    max: 15,
    evidence: `${p.category ?? 'no category'} carries ${structural}/15 structural risk`,
    known: true,
  });

  // Negative momentum: a sharp decline is a signal, not a verdict.
  const decline = p.change_7d === null ? 0 : p.change_7d >= -20 ? 0 : Math.round(band(-p.change_7d - 20, 0, 40) * 15);
  factors.push({
    label: 'Negative momentum',
    points: decline,
    max: 15,
    evidence: p.change_7d === null ? 'no 7-day change recorded' : `${p.change_7d.toFixed(2)}% over 7 days`,
    known: p.change_7d !== null,
  });

  // The unverifiable penalty: the snapshot carries no audit, ownership, contract or incident data.
  // Charging a flat 15 is the honest move — the alternative is implying a protocol is safe because
  // nobody looked.
  factors.push({
    label: 'Unverifiable security posture',
    points: 15,
    max: 15,
    evidence: 'the snapshot carries no audit status, contract verification, ownership privileges or exploit history',
    known: false,
  });

  const score = Math.min(100, factors.reduce((sum, f) => sum + f.points, 0));
  return {
    score,
    level: riskLevel(score),
    factors,
    unknown: [
      'Smart contract audit status',
      'Contract verification',
      'Ownership and admin privileges',
      'Proxy and upgradeability',
      'Exploit history',
    ],
  };
}

/** One valuation scenario: the multipliers it moves and the value it produces. */
export interface ValuationScenario {
  name: 'conservative' | 'base' | 'optimistic';
  label: string;
  category_multiple: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  implied_value_usd: number;
}

/** The three scenarios around one protocol's base valuation. */
export function valuationScenarios(
  p: SnapshotProtocol,
  age: number | null,
  categoryMult: number,
  baseMultiple: number,
  growthWeight: number,
  maturityFloor: number,
  maturityRange: number,
  maturityDays: number,
  unknownAgeDays: number,
  capUsd: number,
): ValuationScenario[] {
  const ageForModel = age ?? unknownAgeDays;
  const clampedAge = Math.min(Math.max(ageForModel, 0), maturityDays);
  const maturity = maturityFloor + (clampedAge / maturityDays) * maturityRange;
  const rawGrowth = p.change_7d === null ? 0 : p.change_7d;

  function value(catMult: number, growthPct: number): number {
    const g = 1 + (growthPct / 100) * growthWeight;
    return Math.max(1, Math.min(capUsd, Math.round(p.tvl_usd * catMult * baseMultiple * g * maturity)));
  }

  const baseGrowth = clamp(rawGrowth, -60, 120);
  const conservativeGrowth = clamp(rawGrowth, -60, 20);
  const optimisticGrowth = clamp(rawGrowth, 0, 120);

  return [
    {
      name: 'conservative',
      label: 'Conservative',
      category_multiple: Math.round(categoryMult * 0.85 * 100) / 100,
      growth_pct: Math.round(conservativeGrowth * 10) / 10,
      growth_multiplier: Math.round((1 + (conservativeGrowth / 100) * growthWeight) * 10000) / 10000,
      maturity_multiplier: Math.round(maturity * 10000) / 10000,
      implied_value_usd: value(categoryMult * 0.85, conservativeGrowth),
    },
    {
      name: 'base',
      label: 'Base',
      category_multiple: Math.round(categoryMult * 100) / 100,
      growth_pct: Math.round(baseGrowth * 10) / 10,
      growth_multiplier: Math.round((1 + (baseGrowth / 100) * growthWeight) * 10000) / 10000,
      maturity_multiplier: Math.round(maturity * 10000) / 10000,
      implied_value_usd: value(categoryMult, baseGrowth),
    },
    {
      name: 'optimistic',
      label: 'Optimistic',
      category_multiple: Math.round(categoryMult * 1.15 * 100) / 100,
      growth_pct: Math.round(optimisticGrowth * 10) / 10,
      growth_multiplier: Math.round((1 + (optimisticGrowth / 100) * growthWeight) * 10000) / 10000,
      maturity_multiplier: Math.round(maturity * 10000) / 10000,
      implied_value_usd: value(categoryMult * 1.15, optimisticGrowth),
    },
  ];
}

/** A discovery signal: what changed, how strongly, and the evidence a reader can check. */
export interface DiscoverySignal {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  intelligence: number;
  risk: number;
  signal_type: 'high-momentum' | 'new-discovery' | 'ecosystem-growth' | 'unusual-activity' | 'high-risk' | 'long-pre-token';
  severity: 'info' | 'watch' | 'strong';
  headline: string;
  evidence: string[];
}

/**
 * The discovery signals. Each is a statement about an observable difference in the snapshot, never a
 * prediction: "this protocol grew 40% in seven days" is a signal, "this protocol will launch" is not.
 */
export function discoverySignals(
  protocols: SnapshotProtocol[],
  scored: Map<string, { intelligence: number; risk: number; age: number | null }>,
  floorUsd: number,
): DiscoverySignal[] {
  const out: DiscoverySignal[] = [];
  for (const p of protocols) {
    const s = scored.get(p.slug);
    if (s === undefined) continue;
    const base = {
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_days: s.age,
      intelligence: s.intelligence,
      risk: s.risk,
    };

    // High momentum: a strong seven-day rise. A small protocol that triples is exactly the kind of
    // early signal a radar exists to surface, so the TVL bar here is deliberately low: $5M is the
    // snapshot's own intake floor, not the watchlist floor.
    if (p.change_7d !== null && p.change_7d >= 25 && p.tvl_usd >= 5_000_000) {
      const big = p.tvl_usd >= floorUsd;
      out.push({
        ...base,
        signal_type: 'high-momentum',
        severity: p.change_7d >= 100 && big ? 'strong' : p.change_7d >= 50 ? 'watch' : 'info',
        headline: `TVL up ${p.change_7d.toFixed(1)}% in seven days`,
        evidence: [
          `7-day change: +${p.change_7d.toFixed(2)}%`,
          `TVL: $${(p.tvl_usd / 1e6).toFixed(1)}M${big ? `, at or above the $${(floorUsd / 1e6).toFixed(0)}M floor` : `, below the $${(floorUsd / 1e6).toFixed(0)}M watchlist floor`}`,
          `Intelligence score ${s.intelligence.toFixed(1)} of 100`,
        ],
      });
    }

    // New discovery: a young protocol already carrying meaningful TVL.
    if (s.age !== null && s.age <= 120 && p.tvl_usd >= 20_000_000) {
      out.push({
        ...base,
        signal_type: 'new-discovery',
        severity: s.age <= 60 && p.tvl_usd >= 100_000_000 ? 'strong' : s.age <= 90 ? 'watch' : 'info',
        headline: `Listed ${s.age} days ago and already at $${(p.tvl_usd / 1e6).toFixed(0)}M TVL`,
        evidence: [
          `First tracked: ${p.listed_at ?? 'unknown'}`,
          `Age: ${s.age} days`,
          `TVL: $${(p.tvl_usd / 1e6).toFixed(1)}M`,
        ],
      });
    }

    // Ecosystem growth: a protocol deployed across many chains.
    if (p.chains.length >= 5) {
      out.push({
        ...base,
        signal_type: 'ecosystem-growth',
        severity: p.chains.length >= 20 ? 'strong' : p.chains.length >= 10 ? 'watch' : 'info',
        headline: `Deployed on ${p.chains.length} chains`,
        evidence: [
          `Chains: ${p.chains.slice(0, 6).join(', ')}${p.chains.length > 6 ? ` and ${p.chains.length - 6} more` : ''}`,
          `TVL: $${(p.tvl_usd / 1e6).toFixed(1)}M across those chains`,
        ],
      });
    }

    // Unusual activity: a sharp move in either direction, on a protocol large enough that the move
    // is not just a rounding artefact.
    if (p.change_7d !== null && Math.abs(p.change_7d) >= 50 && p.tvl_usd >= 20_000_000) {
      out.push({
        ...base,
        signal_type: 'unusual-activity',
        severity: Math.abs(p.change_7d) >= 100 ? 'strong' : 'watch',
        headline: `Sharp ${p.change_7d > 0 ? 'inflow' : 'outflow'}: ${p.change_7d.toFixed(1)}% in seven days`,
        evidence: [
          `7-day change: ${p.change_7d.toFixed(2)}%`,
          `TVL: $${(p.tvl_usd / 1e6).toFixed(1)}M`,
          `A move this size is worth a look, not a conclusion`,
        ],
      });
    }

    // High risk: a score that lands in the top band.
    if (s.risk >= 61) {
      out.push({
        ...base,
        signal_type: 'high-risk',
        severity: s.risk >= 81 ? 'strong' : 'watch',
        headline: `Risk score ${s.risk} of 100 — ${s.risk >= 81 ? 'critical' : 'high'}`,
        evidence: [
          `Risk score: ${s.risk}/100`,
          `TVL: $${(p.tvl_usd / 1e6).toFixed(1)}M`,
          `Security posture unverifiable from the snapshot`,
        ],
      });
    }

    // Long pre-token: a protocol that has run a long time without a token on record.
    if (s.age !== null && s.age >= 730 && p.tvl_usd >= floorUsd) {
      out.push({
        ...base,
        signal_type: 'long-pre-token',
        severity: s.age >= 1460 ? 'watch' : 'info',
        headline: `${Math.floor(s.age / 365)}+ years with no token on record`,
        evidence: [
          `First tracked: ${p.listed_at ?? 'unknown'}`,
          `Age: ${s.age} days`,
          `TVL: $${(p.tvl_usd / 1e6).toFixed(1)}M`,
          `This is a statement about DefiLlama's record, not a launch prediction`,
        ],
      });
    }
  }
  return out;
}
