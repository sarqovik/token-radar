// The token radar's value model, version radar-2.
//
// One sealed snapshot of the protocol universe in, one ranked board out. Every figure the model uses
// comes from the snapshot's own ten fields: TVL, seven-day change, listing date, category and chains.
// No protocol name is ever special-cased and no external list is consulted; the same function scores
// every row, so a reader can recompute any implied value from the row's own numbers.
//
// Why a category term at all. A launch is worth what the market pays for the thing being launched.
// Two protocols with the same TVL are not worth the same token: a risk curator that allocates other
// people's capital has no float to hand out, while a lending market or a DEX with real fee flow has a
// claim on revenue a buyer can price. The multiple below is the model's claim about that difference,
// stated in the dashboard and changeable in the sandbox, never a hidden list of favourites.
//
//   base       = tvl_usd x CATEGORY_MULTIPLE[category] x BASE_MULTIPLE
//   growth     = clamp(change_7d, -60, 120) per cent, weighted by GROWTH_WEIGHT
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = MATURITY_FLOOR + min(age_days, MATURITY_DAYS) / MATURITY_DAYS x MATURITY_RANGE
//                (age unknown: UNKNOWN_AGE_DAYS; a protocol younger than YOUNG_DAYS forfeits part of
//                 the maturity credit because its TVL has not survived a full cycle)
//   implied    = max(1, round(base x growthMult x maturity))
//
// The product is capped so a single outlier cannot flatten the rest of the board into one value.

import { intelligenceScore, riskAssessment, valuationScenarios, discoverySignals, SCORE_COMPONENTS } from './intelligence.ts';
import type { IntelligenceScore, RiskAssessment, ValuationScenario, DiscoverySignal } from './intelligence.ts';

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  young_days: number;
  young_penalty: number;
  value_cap_usd: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1095,
  unknown_age_days: 365,
  young_days: 180,
  young_penalty: 0.15,
  value_cap_usd: 100_000_000_000_000,
};

/**
 * What a dollar of TVL is worth at launch, by category. The default is 1.0: a category the model has
 * no claim about is scored as the baseline, never dropped. Keys are matched case-insensitively
 * against the snapshot's own `category` string, longest key first, so "Liquid Staking" wins over
 * "Staking" without the model having to enumerate every spelling DefiLlama uses.
 *
 * The ordering is the model's argument, not a fact: fee-bearing venues (DEX, perps, lending) earn a
 * claim a buyer can price; allocators and curators earn a fee on other people's capital and hand out
 * no float; bridges and chain infrastructure are usually funded by their own chain, not a sale.
 */
export const CATEGORY_MULTIPLE: Record<string, number> = {
  'liquid staking': 1.35,
  'liquid restaking': 1.3,
  'restaking': 1.3,
  'perpetual': 1.3,
  'derivative': 1.25,
  'dex': 1.25,
  'dexs': 1.25,
  'lending': 1.2,
  'cdp': 1.15,
  'collateral market': 1.15,
  'yield': 1.1,
  'basis trading': 1.1,
  'leveraged farm': 1.1,
  'rwa': 1.1,
  'stablecoin': 1.05,
  'insurance': 1.0,
  'bridge': 0.85,
  'canonical bridge': 0.85,
  'chain': 0.8,
  'cex': 0.7,
  'risk curator': 0.75,
  'curator': 0.75,
  'onchain capital allocator': 0.7,
  'allocator': 0.7,
  'governance incentive': 0.65,
  'payments': 0.9,
  'cefi': 0.9,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols the watchlist leaves out that the early radar carries, by TVL. */
export const EARLY_ROWS = 260;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  intelligence: IntelligenceScore;
  risk: RiskAssessment;
  scenarios: ValuationScenario[];
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  intelligence_score: number;
  intelligence_parts: { key: string; label: string; score: number | null; weight: number; points: number; note: string }[];
  intelligence_excluded: string[];
  risk_score: number;
  risk_level: string;
  risk_factors: { label: string; points: number; max: number; evidence: string; known: boolean }[];
  risk_unknown: string[];
  scenarios: { name: string; label: string; implied_value_usd: number; category_multiple: number; growth_pct: number }[];
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The aggregates the overview page shows, all computed from the board. */
export interface RadarAggregates {
  total_protocols: number;
  board_tvl_usd: number;
  pre_token_count: number;
  emerging_count: number;
  high_risk_count: number;
  avg_intelligence: number;
  avg_risk: number;
  categories: { name: string; count: number; tvl_usd: number }[];
  chains: { name: string; count: number; tvl_usd: number }[];
  score_bands: { label: string; count: number }[];
  risk_bands: { label: string; count: number }[];
  tvl_bands: { label: string; count: number }[];
}

/** Everything the dashboard needs: the board, the live set, the aggregates, the signals, the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  below_floor_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  aggregates: RadarAggregates;
  signals: DiscoverySignal[];
  score_components: { key: string; label: string; weight: number; basis: string }[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/**
 * The category's multiple: the longest key that appears in the protocol's own category string, or
 * 1.0 when the snapshot names no category the model has a claim about. Matching the longest key first
 * keeps "Liquid Staking" from being read as "Staking" and "Dexs" from being read as "Dex".
 */
export function categoryMultiple(category: string | null): number {
  if (category === null) return 1;
  const haystack = category.toLowerCase();
  let bestKey = '';
  let bestValue = 1;
  for (const [key, value] of Object.entries(CATEGORY_MULTIPLE)) {
    if (haystack.includes(key) && key.length > bestKey.length) {
      bestKey = key;
      bestValue = value;
    }
  }
  return bestValue;
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): {
  implied: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  categoryMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const clampedAge = Math.min(Math.max(ageForModel, 0), model.maturity_days);
  let maturityMult = model.maturity_floor + (clampedAge / model.maturity_days) * model.maturity_range;
  // A protocol younger than young_days has not held its TVL through a full cycle; the model takes the
  // penalty once, as a flat subtraction, so the ordering inside the young cohort is still its TVL.
  if (age !== null && age < model.young_days) {
    maturityMult = Math.max(model.maturity_floor * 0.5, maturityMult - model.young_penalty);
  }
  const categoryMult = categoryMultiple(protocol.category);
  const base = protocol.tvl_usd * categoryMult * model.base_multiple;
  const raw = base * growthMult * maturityMult;
  const implied = Math.max(1, Math.min(model.value_cap_usd, Math.round(raw)));
  return { implied, growthPct, growthMult, maturityMult, categoryMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/**
 * Names that mark a wrapped, staked or bridged product of a token that already trades. Such a protocol
 * records no token of its own, but its launch is not a launch: the claim belongs to the underlying
 * token, so ranking it as a pre-token candidate would be the board's first error. The rule is the
 * house's own, applied to the protocol's name, and it is the same rule for every row.
 */
const WRAPPED_WORD = /\b(wrapped|staked|staking|bridged?)\b|\bst[A-Z]{2,}\b/;

/** An exchange's own product: it launches nothing the exchange has not already priced. */
const EXCHANGE_PREFIX = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini|htx|kucoin|mexc)\b/i;

/** Categories that are a derivative of another protocol's token, never a first launch. */
const DERIVATIVE_CATEGORY = new Set([
  'bridge',
  'canonical bridge',
  'liquid staking',
  'liquid restaking',
  'restaked btc',
  'cex',
]);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is a wrapped, staked or bridged product of a token that already trades, or an
 * exchange's own venue. Its record shows no token, but the launch a reader would farm does not exist:
 * the value already sits in the underlying. The board keeps these out of the ranked pre-token rows.
 */
export function isDerivativeProduct(p: SnapshotProtocol): boolean {
  if (WRAPPED_WORD.test(p.name)) return true;
  if (EXCHANGE_PREFIX.test(p.name)) return true;
  if (p.category !== null && DERIVATIVE_CATEGORY.has(p.category.toLowerCase())) return true;
  return false;
}

/**
 * Whether a protocol is one the board may rank: it records no token, it is not an exchange's own
 * venue, it is not a wrapped or staked product of a token that trades, and its name carries no
 * version marker. A protocol that fails this is not a launch candidate at all.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (isDerivativeProduct(p)) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols the watchlist leaves out, by TVL, capped. Above the floor these
  // are protocols the house rule filtered for a reason that no longer holds (a version marker, a parent
  // protocol, a name that reads like a wrapped product); below it they are the small protocols the
  // radar exists to surface before anyone else sees them. Both are rankable subjects.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, categoryMult, age } = impliedValue(p, snapshot.as_of, model);
    const intelligence = intelligenceScore(p, categoryMult, age);
    const risk = riskAssessment(p, age);
    const scenarios = valuationScenarios(
      p, age, categoryMult, model.base_multiple, model.growth_weight,
      model.maturity_floor, model.maturity_range, model.maturity_days, model.unknown_age_days, model.value_cap_usd,
    );
    return { p, implied, growthPct, growthMult, maturityMult, categoryMult, age, intelligence, risk, scenarios };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      base_multiple: model.base_multiple,
      category_multiple: round4(s.categoryMult),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    intelligence: s.intelligence,
    risk: s.risk,
    scenarios: s.scenarios,
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Gas cost per chain, in whole dollars, for one setup transaction. */
function gasFor(chain: string): number {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 12;
  if (c === 'arbitrum' || c === 'base' || c === 'optimism' || c === 'polygon' || c === 'linea') return 1;
  if (c === 'solana' || c === 'sui' || c === 'aptos') return 1;
  if (c === 'bsc' || c === 'avalanche') return 2;
  return 3;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow, with the venue's own verb. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the vault shares, not the underlying.`;
  }
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain}, borrow a small amount against it, and keep both legs open.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('basis')) {
    return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the position in range.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds inside its own app.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token.`;
  }
  if (c.includes('perpetual') || c.includes('derivative')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position on ${chain}.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} and place one market position on ${name} on ${chain}, then leave it to resolve.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it across a snapshot.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield asset on ${chain} through ${name} and hold it in the same wallet.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the full term.`;
  }
  if (c.includes('chain')) {
    return `Bridge $${capital} of USDC onto ${name} and use one app on it, so the address has activity on the chain.`;
  }
  if (c.includes('payment')) {
    return `Route $${capital} of a real payment through ${name} on ${chain} and keep the receipt.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open across a snapshot.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const action = actionFor(p, capital, chain);
  const ageNote =
    age === null
      ? 'its listing date is not recorded, so treat it as a young protocol'
      : age < 180
        ? `it has run ${age} days, so the position has to cover its first full cycle`
        : `it has run ${age} days without a token, so the record is the evidence`;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm on ${chain}, and keep its seed phrase offline.`,
      cost: `about $${gas} of gas for the first transaction`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gas * 2} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week on ${p.name} — a deposit, a borrow, a swap or a vote — from the same wallet.`,
      cost: `about $${gas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days: ${ageNote}.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page and claim only from the link the protocol publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    intelligence_score: row.intelligence.score,
    intelligence_parts: row.intelligence.parts.map((p) => ({
      key: p.key, label: p.label, score: p.score, weight: p.weight, points: p.points, note: p.note,
    })),
    intelligence_excluded: row.intelligence.excluded,
    risk_score: row.risk.score,
    risk_level: row.risk.level,
    risk_factors: row.risk.factors,
    risk_unknown: row.risk.unknown,
    scenarios: row.scenarios.map((s) => ({
      name: s.name, label: s.label, implied_value_usd: s.implied_value_usd,
      category_multiple: s.category_multiple, growth_pct: s.growth_pct,
    })),
    farm_steps: row.farm_steps,
  };
}

/** The aggregates the overview page reads, computed once from the finished board. */
function buildAggregates(board: BoardRow[], snapshot: Snapshot): RadarAggregates {
  const byCategory = new Map<string, { count: number; tvl: number }>();
  const byChain = new Map<string, { count: number; tvl: number }>();
  let boardTvl = 0;
  let intelligenceSum = 0;
  let riskSum = 0;
  const scoreBands = [0, 0, 0, 0, 0];
  const riskBands = [0, 0, 0, 0, 0];
  const tvlBands = [0, 0, 0, 0];

  for (const r of board) {
    boardTvl += r.tvl_usd;
    intelligenceSum += r.intelligence.score;
    riskSum += r.risk.score;

    const cat = r.category ?? 'Other';
    const c = byCategory.get(cat) ?? { count: 0, tvl: 0 };
    c.count += 1;
    c.tvl += r.tvl_usd;
    byCategory.set(cat, c);

    for (const chain of r.chains) {
      const ch = byChain.get(chain) ?? { count: 0, tvl: 0 };
      ch.count += 1;
      ch.tvl += r.tvl_usd;
      byChain.set(chain, ch);
    }

    // Score bands: 0-20, 20-40, 40-60, 60-80, 80-100.
    scoreBands[Math.min(4, Math.floor(r.intelligence.score / 20))]! += 1;
    // Risk bands follow the published thresholds.
    const riskIdx = r.risk.score <= 20 ? 0 : r.risk.score <= 40 ? 1 : r.risk.score <= 60 ? 2 : r.risk.score <= 80 ? 3 : 4;
    riskBands[riskIdx]! += 1;
    // TVL bands.
    const tvlIdx = r.tvl_usd >= 1e9 ? 3 : r.tvl_usd >= 1e8 ? 2 : r.tvl_usd >= 2.5e7 ? 1 : 0;
    tvlBands[tvlIdx]! += 1;
  }

  const sortBy = (m: Map<string, { count: number; tvl: number }>) =>
    [...m.entries()]
      .map(([name, v]) => ({ name, count: v.count, tvl_usd: v.tvl }))
      .sort((a, b) => b.count - a.count || b.tvl_usd - a.tvl_usd);

  return {
    total_protocols: snapshot.protocols.length,
    board_tvl_usd: Math.round(boardTvl),
    pre_token_count: board.length,
    emerging_count: board.filter((r) => r.intelligence.score >= 60 && r.risk.score <= 40).length,
    high_risk_count: board.filter((r) => r.risk.score >= 61).length,
    avg_intelligence: board.length === 0 ? 0 : Math.round((intelligenceSum / board.length) * 10) / 10,
    avg_risk: board.length === 0 ? 0 : Math.round((riskSum / board.length) * 10) / 10,
    categories: sortBy(byCategory),
    chains: sortBy(byChain),
    score_bands: [
      { label: '0–20', count: scoreBands[0]! },
      { label: '20–40', count: scoreBands[1]! },
      { label: '40–60', count: scoreBands[2]! },
      { label: '60–80', count: scoreBands[3]! },
      { label: '80–100', count: scoreBands[4]! },
    ],
    risk_bands: [
      { label: 'Low', count: riskBands[0]! },
      { label: 'Moderate', count: riskBands[1]! },
      { label: 'Elevated', count: riskBands[2]! },
      { label: 'High', count: riskBands[3]! },
      { label: 'Critical', count: riskBands[4]! },
    ],
    tvl_bands: [
      { label: 'Under $25M', count: tvlBands[0]! },
      { label: '$25M–$100M', count: tvlBands[1]! },
      { label: '$100M–$1B', count: tvlBands[2]! },
      { label: 'Over $1B', count: tvlBands[3]! },
    ],
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const belowFloor = board.filter((r) => r.tvl_usd < snapshot.floor_usd).length;
  const aggregates = buildAggregates(board, snapshot);

  // The discovery engine reads the same scored rows, so a signal and a board row never disagree.
  // Signals are taken proportionally across severities so the feed shows a real mix rather than
  // sixty strong signals and nothing else: strong first, then watch, then info.
  const scoredMap = new Map(
    board.map((r) => [r.slug, { intelligence: r.intelligence.score, risk: r.risk.score, age: r.age_days }]),
  );
  const boardProtocols = board.map((r) => snapshot.protocols.find((p) => p.slug === r.slug)!).filter(Boolean);
  const allSignals = discoverySignals(boardProtocols, scoredMap, snapshot.floor_usd);
  const bySeverity = (sev: string) =>
    allSignals.filter((s) => s.severity === sev).sort((a, b) => b.intelligence - a.intelligence);
  const signals = [
    ...bySeverity('strong').slice(0, 18),
    ...bySeverity('watch').slice(0, 24),
    ...bySeverity('info').slice(0, 18),
  ];

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    below_floor_size: belowFloor,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    aggregates,
    signals,
    score_components: SCORE_COMPONENTS.map((c) => ({ key: c.key, label: c.label, weight: c.weight, basis: c.basis })),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
