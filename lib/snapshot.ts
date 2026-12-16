// One view of the market: pool lists, then gates, then token details for what is left.
import { NoBudget, poolCandles, poolLists, tokenInfo } from "./coingecko.ts";
import { infoGates, isEstablished, poolGates, runChecks, total, type Candles, type Check, type Gate, type Info, type Pool, type View } from "./rules.ts";

export type Ranked = { pool: Pool; info: Info; candles: Candles | null; gates: Gate[]; established: boolean; checks: Record<View, Check[]>; score: Record<View, number> };
export type Excluded = { pool: Pool; gates: Gate[]; failed: Gate[] };
export type Snapshot = { ranked: Ranked[]; excluded: Excluded[]; waiting: Pool[]; candlesMissing: number; updatedAt: string };

let memo: { at: number; value: Promise<Snapshot> } | null = null;

export function getSnapshot(): Promise<Snapshot> {
  if (memo && Date.now() - memo.at < 60_000) return memo.value;
  const value = build();
  memo = { at: Date.now(), value };
  value.catch(() => (memo = null));
  return value;
}

/** Runs lookups a few at a time. A failed one becomes null and is tried again on a later visit. */
async function lookup<T, R>(items: T[], fn: (x: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i]);
      } catch (e) {
        if (!(e instanceof NoBudget)) console.error((e as Error).message);
      }
    }
  }));
  return out;
}

async function build(): Promise<Snapshot> {
  const lists = await poolLists();
  const main = new Map<string, Pool>(); // the deepest pool seen for each token
  for (const p of lists.flatMap((l) => l.pools)) if (p.reserve > (main.get(p.mint)?.reserve ?? -1)) main.set(p.mint, p);

  const now = Date.now();
  const excluded: Excluded[] = [];
  const open: { pool: Pool; gates: Gate[] }[] = [];
  for (const pool of main.values()) {
    const gates = poolGates(pool, now);
    const failed = gates.filter((g) => g.pass === false);
    if (failed.length) excluded.push({ pool, gates, failed });
    else open.push({ pool, gates });
  }
  open.sort((a, b) => b.pool.reserve - a.pool.reserve);

  const infos = await lookup(open, (o) => tokenInfo(o.pool.mint));
  const waiting: Pool[] = [];
  const passed: { pool: Pool; gates: Gate[]; info: Info }[] = [];
  open.forEach((o, i) => {
    const info = infos[i];
    if (!info) return void waiting.push(o.pool);
    const gates = [...infoGates(info), ...o.gates];
    const failed = gates.filter((g) => g.pass === false);
    if (failed.length) excluded.push({ pool: o.pool, gates, failed });
    else passed.push({ pool: o.pool, gates, info });
  });

  const candles = await lookup(passed, (p) => poolCandles(p.pool.pool));
  const ranked = passed.map((p, i): Ranked => {
    const checks = { "24h": runChecks(p.pool, p.info, candles[i], "24h", now), "6h": runChecks(p.pool, p.info, candles[i], "6h", now) };
    return { ...p, candles: candles[i], established: isEstablished(p.pool, now), checks, score: { "24h": total(checks["24h"]), "6h": total(checks["6h"]) } };
  });
  excluded.sort((a, b) => b.pool.reserve - a.pool.reserve);
  const updatedAt = lists.map((l) => l.fetchedAt).sort()[0];
  return { ranked, excluded, waiting, candlesMissing: candles.filter((c) => !c).length, updatedAt };
}

export const byScore = (view: View) => (a: Ranked, b: Ranked) => b.score[view] - a.score[view] || b.pool.reserve - a.pool.reserve;
