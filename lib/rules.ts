// The health rules. Pure functions, no AI: each gate and check keeps the CoinGecko value behind it.

export type View = "24h" | "6h";

export type Pool = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  pool: string;
  reserve: number;
  fdv: number | null;
  createdAt: string | null;
  vol: Record<View, number | null>;
  buys: Record<View, number | null>;
  sells: Record<View, number | null>;
  buyers: Record<View, number | null>;
  sellers: Record<View, number | null>;
  change24h: number | null;
};

export type Info = {
  honeypot: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  top10: number | null;
  gtScore: number | null;
  checkedAt: string;
};

export type Candles = { high7d: number | null; last: number | null; checkedAt: string };

export type Gate = { key: string; title: string; rule: string; value: string; field: string; pass: boolean | null };
export type Check = { key: string; title: string; rule: string; field: string; points: number; max: number; why: string };

export const MIN_LIQUIDITY = 100_000;
export const MIN_AGE_DAYS = 3;
export const ESTABLISHED = { fdv: 50_000_000, ageDays: 90 };

export function usd(n: number | null): string {
  if (n === null) return "no data";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2).replace(".00", "")}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}k`;
  return `$${n.toFixed(0)}`;
}
const int = (n: number) => Math.round(n).toLocaleString("en-US");
const pct = (n: number) => `${n.toFixed(1)}%`;

export function ageDays(p: Pool, now = Date.now()): number | null {
  const t = p.createdAt ? Date.parse(p.createdAt) : NaN;
  return Number.isFinite(t) ? (now - t) / 86_400_000 : null;
}

export function days(n: number | null): string {
  if (n === null) return "no data";
  if (n < 2) return `${(n * 24).toFixed(0)} hours`;
  return n < 10 ? `${n.toFixed(1)} days` : `${int(n)} days`;
}

/** Gates answered by the pool list alone, so failing tokens never cost a token-info call. */
export function poolGates(p: Pool, now = Date.now()): Gate[] {
  const age = ageDays(p, now);
  return [
    { key: "age", title: "Main pool old enough", rule: "Main pool is at least 3 days old", value: days(age), field: "pool_created_at", pass: age !== null && age >= MIN_AGE_DAYS },
    { key: "liquidity", title: "Enough liquidity", rule: "Main pool holds at least $100k", value: usd(p.reserve), field: "reserve_in_usd", pass: p.reserve >= MIN_LIQUIDITY },
  ];
}

/** pass: null means CoinGecko does not know; shown as a note, not a failure. */
export function infoGates(i: Info): Gate[] {
  const say = (v: string | null) => (v === "yes" ? "still active" : v === "no" ? "revoked" : "unknown");
  return [
    {
      key: "honeypot", title: "Not a known honeypot", rule: "Not flagged as a honeypot (a token you cannot sell)", field: "is_honeypot",
      value: i.honeypot === "yes" ? "flagged" : i.honeypot === "no" ? "not flagged" : "unknown to CoinGecko",
      pass: i.honeypot === "yes" ? false : i.honeypot === "no" ? true : null,
    },
    { key: "mint", title: "Nobody can print more", rule: "Mint authority is revoked", value: say(i.mintAuthority), field: "mint_authority", pass: i.mintAuthority === "no" },
    { key: "freeze", title: "Nobody can freeze wallets", rule: "Freeze authority is revoked", value: say(i.freezeAuthority), field: "freeze_authority", pass: i.freezeAuthority === "no" },
  ];
}

export function runChecks(p: Pool, i: Info, c: Candles | null, view: View, now = Date.now()): Check[] {
  const part = view === "24h" ? 1 : 0.25; // a 6h window is a quarter of a day
  const out: Check[] = [];

  out.push({
    key: "depth", title: "Deep liquidity", rule: "Liquidity at least $500k (10) or $2M (20)", field: "reserve_in_usd", max: 20,
    points: p.reserve >= 2e6 ? 20 : p.reserve >= 5e5 ? 10 : 0,
    why: `Liquidity is ${usd(p.reserve)}, ${p.reserve >= 2e6 ? "above the $2M line" : p.reserve >= 5e5 ? "above the $500k line" : "below the $500k line"}.`,
  });

  const ratio = p.fdv ? (p.reserve / p.fdv) * 100 : null;
  out.push({
    key: "ratio", title: "Liquidity vs size", rule: "Liquidity at least 5% of full valuation (FDV)", field: "reserve_in_usd, fdv_usd", max: 10,
    points: ratio !== null && ratio >= 5 ? 10 : 0,
    why: ratio === null ? "CoinGecko has no valuation for this token." : `Liquidity is ${pct(ratio)} of the ${usd(p.fdv)} valuation, ${ratio >= 5 ? "above" : "below"} the 5% line.`,
  });

  const vol = p.vol[view];
  const [lo, hi] = [0.2 * part, 3 * part];
  const turn = vol !== null && p.reserve > 0 ? vol / p.reserve : null;
  const turnOk = turn !== null && turn >= lo && turn <= hi;
  out.push({
    key: "volume", title: "Real trading, not churn", rule: `${view} volume between ${lo}x and ${hi}x of liquidity`, field: `volume_usd.${view === "24h" ? "h24" : "h6"}`, max: 15,
    points: turnOk ? 15 : 0,
    why: turn === null ? "No volume data." : `${view} volume is ${usd(vol)}, or ${turn.toFixed(2)}x liquidity: ${turnOk ? "in the normal range" : turn < lo ? "too quiet" : "suspiciously busy"}.`,
  });

  const [buyers, sellers, buys, sells] = [p.buyers[view], p.sellers[view], p.buys[view], p.sells[view]];
  const [needB, needS] = [300 * part, 200 * part];
  const crowd = buyers !== null && sellers !== null && buyers >= needB && sellers >= needS;
  const bs = buys !== null && sells ? buys / sells : null;
  const balanced = bs !== null && bs >= 0.6 && bs <= 1.6;
  out.push({
    key: "traders", title: "Many traders", rule: `At least ${needB} buyers and ${needS} sellers in ${view} (10), buys to sells between 0.6 and 1.6 (5)`, field: `transactions.${view === "24h" ? "h24" : "h6"}`, max: 15,
    points: (crowd ? 10 : 0) + (balanced ? 5 : 0),
    why: buyers === null || sellers === null ? "No trader data." : `${int(buyers)} buyers and ${int(sellers)} sellers in ${view}${bs === null ? "" : `, with ${bs.toFixed(2)} buys per sell`}.`,
  });

  out.push({
    key: "holders", title: "Spread-out holders", rule: "Top 10 wallets hold 30% or less", field: "holders.distribution_percentage.top_10", max: 15,
    points: i.top10 !== null && i.top10 <= 30 ? 15 : 0,
    why: i.top10 === null ? "CoinGecko has no holder data." : `The top 10 wallets hold ${pct(i.top10)}, ${i.top10 <= 30 ? "within" : "over"} the 30% line.`,
  });

  const age = ageDays(p, now);
  out.push({
    key: "age", title: "Track record", rule: "Main pool older than 7 days (5) or 30 days (10)", field: "pool_created_at", max: 10,
    points: age === null ? 0 : age > 30 ? 10 : age > 7 ? 5 : 0,
    why: `The main pool is ${days(age)} old.`,
  });

  const ch = p.change24h;
  const drop = c && c.high7d && c.last !== null ? Math.max(0, (1 - c.last / c.high7d) * 100) : null;
  out.push({
    key: "calm", title: "Calm price", rule: "24h move within 25% (5), less than 40% under the 7-day high (5)", field: "price_change_percentage.h24, pool OHLCV", max: 10,
    points: (ch !== null && Math.abs(ch) <= 25 ? 5 : 0) + (drop !== null && drop < 40 ? 5 : 0),
    why: `${ch === null ? "No 24h price change." : `Price moved ${ch > 0 ? "+" : ""}${pct(ch)} in 24h.`} ${drop === null ? (c ? "No 7-day price data." : "7-day price not checked yet, so it earns no points for now.") : `It is ${pct(drop)} under its 7-day high.`}`,
  });

  out.push({
    key: "gt", title: "Outside opinion", rule: "GeckoTerminal GT Score 75 or higher", field: "gt_score", max: 5,
    points: i.gtScore !== null && i.gtScore >= 75 ? 5 : 0,
    why: i.gtScore === null ? "No GT Score." : `GT Score is ${i.gtScore.toFixed(0)} out of 100.`,
  });
  return out;
}

export const total = (checks: Check[]) => checks.reduce((s, c) => s + c.points, 0);

export function isEstablished(p: Pool, now = Date.now()): boolean {
  return (p.fdv ?? 0) >= ESTABLISHED.fdv && (ageDays(p, now) ?? 0) >= ESTABLISHED.ageDays;
}
