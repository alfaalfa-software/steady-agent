// CoinGecko client (server only), built on endpoints the free Demo plan allows.
// The key is sent as a header and never reaches the browser.
import { unstable_cache } from "next/cache";
import type { Candles, Info, Pool } from "./rules.ts";

const BASE = "https://api.coingecko.com/api/v3/onchain/networks/solana";
const HOUR = 3600;
export const REFRESH_HOURS = 2;

export class NoBudget extends Error {}

// The Demo plan's per-minute limit: stay under 30 calls. What does not fit waits for a later visit.
const PER_MINUTE = 28;
let calls: number[] = [];
function take() {
  const now = Date.now();
  calls = calls.filter((t) => now - t < 60_000);
  if (calls.length >= PER_MINUTE) throw new NoBudget("CoinGecko calls for this minute are used up");
  calls.push(now);
}

async function get(path: string): Promise<any> {
  const key = process.env.COINGECKO_DEMO_KEY;
  if (!key) throw new Error("COINGECKO_DEMO_KEY is not set");
  take();
  const res = await fetch(BASE + path, {
    headers: { accept: "application/json", "x-cg-demo-api-key": key },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return null;
  if (res.status === 429) throw new NoBudget("CoinGecko rate limit reached");
  if (!res.ok) throw new Error(`CoinGecko answered ${res.status} on ${path.split("?")[0]}`);
  return res.json();
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// Wrapped SOL, stablecoins, staked SOL and wrapped majors would always win, so they are left out.
const SKIP_SYMBOL = /USD|^(USDT?|PYUSD|CASH|EURC|FDUSD|DAI|W?SOL|[A-Z]{1,6}SOL|.{0,3}BTC.{0,2}|W?ETH|ZEC)$/i;

export function parsePools(body: any): Pool[] {
  const tokens = new Map<string, any>();
  for (const x of [...(body?.included ?? []), ...(body?.data ?? [])]) if (x.type === "token") tokens.set(x.id, x.attributes);
  const pools = [...(body?.data ?? []), ...(body?.included ?? [])].filter((x: any) => x.type === "pool");
  const out: Pool[] = [];
  for (const p of pools) {
    const a = p.attributes ?? {};
    const id = String(p.relationships?.base_token?.data?.id ?? "");
    const t = tokens.get(id);
    if (!t || SKIP_SYMBOL.test(t.symbol ?? "")) continue;
    const tx = (w: string, k: string) => num(a.transactions?.[w]?.[k]);
    const both = (k: string) => ({ "24h": tx("h24", k), "6h": tx("h6", k) });
    out.push({
      mint: id.replace(/^solana_/, ""), symbol: t.symbol ?? "?", name: t.name ?? "", image: /^https:/.test(t.image_url ?? "") ? t.image_url : null,
      pool: a.address, reserve: num(a.reserve_in_usd) ?? 0, fdv: num(a.fdv_usd), createdAt: a.pool_created_at ?? null,
      vol: { "24h": num(a.volume_usd?.h24), "6h": num(a.volume_usd?.h6) },
      buys: both("buys"), sells: both("sells"), buyers: both("buyers"), sellers: both("sellers"),
      change24h: num(a.price_change_percentage?.h24),
    });
  }
  return out;
}

// Well-known tokens are asked for by address: they rarely appear in the volume or trending lists.
const KNOWN = [
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", // BONK
  "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", // WIF
  "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", // RAY
  "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", // PYTH
  "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", // JTO
  "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", // ORCA
  "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ", // W
  "DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7", // DRIFT
  "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", // POPCAT
  "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", // PUMP
  "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump", // PNUT
  "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", // TRUMP
  "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", // FARTCOIN
];

const LISTS = [
  `/tokens/multi/${KNOWN.join(",")}?include=top_pools`,
  ...[1, 2, 3, 4, 5].map((n) => `/trending_pools?include=base_token&page=${n}`),
  ...[1, 2, 3, 4, 5].map((n) => `/pools?include=base_token&sort=h24_volume_usd_desc&page=${n}`),
];

export type PoolList = { pools: Pool[]; fetchedAt: string };

/** Pool lists, one cache entry per 2-hour slot, so a visitor never sees an older list than that. */
export async function poolLists(): Promise<PoolList[]> {
  const slot = Math.floor(Date.now() / (REFRESH_HOURS * HOUR * 1000));
  const results = await Promise.allSettled(
    LISTS.map((path) =>
      unstable_cache(async (): Promise<PoolList> => ({ pools: parsePools(await get(path)), fetchedAt: new Date().toISOString() }),
        ["pools-v1", path, String(slot)], { revalidate: 3 * HOUR })()
    )
  );
  const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!ok.length) throw (results[0] as PromiseRejectedResult).reason;
  return ok;
}

export const tokenInfo = (mint: string) =>
  unstable_cache(async (): Promise<Info> => {
    const a = (await get(`/tokens/${mint}/info`))?.data?.attributes ?? {};
    const flag = (v: unknown) => (v === true || v === "yes" ? "yes" : v === false || v === "no" ? "no" : null);
    return {
      honeypot: flag(a.is_honeypot), mintAuthority: flag(a.mint_authority), freezeAuthority: flag(a.freeze_authority),
      top10: num(a.holders?.distribution_percentage?.top_10), gtScore: num(a.gt_score), checkedAt: new Date().toISOString(),
    };
  }, ["info-v1", mint], { revalidate: 24 * HOUR })();

export const poolCandles = (pool: string) =>
  unstable_cache(async (): Promise<Candles> => {
    const list: number[][] = (await get(`/pools/${pool}/ohlcv/day?limit=7&currency=usd`))?.data?.attributes?.ohlcv_list ?? [];
    const rows = [...list].sort((a, b) => b[0] - a[0]); // newest first: [time, open, high, low, close, volume]
    return { high7d: rows.length ? Math.max(...rows.map((r) => r[2])) : null, last: rows[0]?.[4] ?? null, checkedAt: new Date().toISOString() };
  }, ["ohlcv-v1", pool], { revalidate: 24 * HOUR })();
