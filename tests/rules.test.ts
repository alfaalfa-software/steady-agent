import assert from "node:assert/strict";
import { test } from "node:test";
import { infoGates, isEstablished, poolGates, runChecks, total, type Info, type Pool } from "../lib/rules.ts";

const now = Date.parse("2026-12-15T00:00:00Z");
const w = (a: number, b: number) => ({ "24h": a, "6h": b });
const pool: Pool = {
  mint: "m", symbol: "T", name: "T", image: null, pool: "p", reserve: 2_500_000, fdv: 40_000_000, createdAt: "2026-01-01T00:00:00Z",
  vol: w(2_500_000, 600_000), buys: w(1000, 250), sells: w(1000, 250), buyers: w(400, 100), sellers: w(300, 70), change24h: 3,
};
const info: Info = { honeypot: null, mintAuthority: "no", freezeAuthority: "no", top10: 20, gtScore: 90, checkedAt: "" };
const candles = { high7d: 1, last: 0.9, checkedAt: "" };
const pts = (p: Partial<Pool>, i: Partial<Info> = {}, c: any = candles, v: "24h" | "6h" = "24h") =>
  Object.fromEntries(runChecks({ ...pool, ...p }, { ...info, ...i }, c, v, now).map((x) => [x.key, x.points]));

test("a token passing everything scores 100 in both views, and maximums add to 100", () => {
  for (const v of ["24h", "6h"] as const) {
    const c = runChecks(pool, info, candles, v, now);
    assert.equal(total(c), 100);
    assert.equal(c.reduce((s, x) => s + x.max, 0), 100);
  }
});

test("gates: thresholds, and unknown is not treated as safe or failed for honeypot", () => {
  const g = (p: Partial<Pool>) => poolGates({ ...pool, ...p }, now).filter((x) => !x.pass).map((x) => x.key);
  assert.deepEqual(g({}), []);
  assert.deepEqual(g({ reserve: 99_999 }), ["liquidity"]);
  assert.deepEqual(g({ createdAt: "2026-12-13T00:00:00Z" }), ["age"]);
  assert.deepEqual(g({ createdAt: null }), ["age"]);
  const i = (x: Partial<Info>) => infoGates({ ...info, ...x }).map((y) => y.pass);
  assert.deepEqual(i({}), [null, true, true]);
  assert.deepEqual(i({ honeypot: "yes", mintAuthority: "yes", freezeAuthority: null }), [false, false, false]);
});

test("partial points and missing data", () => {
  assert.equal(pts({ reserve: 600_000 }).depth, 10);
  assert.equal(pts({ fdv: 60_000_000 }).ratio, 0);
  assert.equal(pts({ vol: w(9_000_000, 0) }).volume, 0);
  assert.equal(pts({ buyers: w(10, 1) }).traders, 5);
  assert.equal(pts({}, { top10: 31 }).holders, 0);
  assert.equal(pts({}, { top10: null }).holders, 0);
  assert.equal(pts({ createdAt: "2026-12-05T00:00:00Z" }).age, 5);
  assert.equal(pts({}, {}, null).calm, 5);
  assert.equal(pts({}, {}, { high7d: 1, last: 0.5, checkedAt: "" }).calm, 5);
});

test("established needs both size and age", () => {
  assert.equal(isEstablished(pool, now), false);
  assert.equal(isEstablished({ ...pool, fdv: 60e6 }, now), true);
  assert.equal(isEstablished({ ...pool, fdv: 60e6, createdAt: "2026-12-01T00:00:00Z" }, now), false);
});
