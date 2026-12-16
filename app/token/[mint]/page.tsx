import Link from "next/link";
import { connection } from "next/server";
import { LoadError, skepticToken, TokenImg } from "@/components/Bits";
import CopyButton from "@/components/CopyButton";
import type { Gate, View } from "@/lib/rules.ts";
import { getSnapshot } from "@/lib/snapshot.ts";

export const maxDuration = 60;

type Props = { params: Promise<{ mint: string }>; searchParams: Promise<{ view?: string }> };

export default async function TokenPage({ params, searchParams }: Props) {
  await connection();
  const { mint } = await params;
  const view: View = (await searchParams).view === "6h" ? "6h" : "24h";
  let snap;
  try {
    snap = await getSnapshot();
  } catch (e) {
    return <><h1>Token</h1><LoadError error={e} /></>;
  }
  const ranked = snap.ranked.find((r) => r.pool.mint === mint);
  const out = snap.excluded.find((r) => r.pool.mint === mint);
  const hit = ranked ?? out;
  if (!hit) {
    const waiting = snap.waiting.some((p) => p.mint === mint);
    return (
      <>
        <h1>{waiting ? "Still being checked" : "Not on today's list"}</h1>
        <p className="lead">
          {waiting ? "This token is waiting for its safety check. Reload in a minute." : "Steady only checks tokens found in CoinGecko's busiest and trending Solana pools, plus a few well-known ones."}{" "}
          <Link href="/">Back to the ranking</Link>
        </p>
      </>
    );
  }
  const { pool, gates } = hit;
  return (
    <>
      <div className="tok">
        <TokenImg src={pool.image} />
        <div>
          <h1>{pool.symbol}</h1>
          <div>{pool.name}</div>
          <div className="mint">{mint}</div>
        </div>
        {ranked && <div className="score">{ranked.score[view]}<small> / 100</small></div>}
      </div>
      <div className="acts">
        <a className="btn main" href={skepticToken(mint)} target="_blank" rel="noreferrer nofollow">Ask Skeptic</a>
        <CopyButton text={mint} />
        <a href={`https://www.geckoterminal.com/solana/pools/${pool.pool}`} target="_blank" rel="noreferrer">Main pool on GeckoTerminal</a>
      </div>
      {out && <p className="lead">Left out of the ranking because it failed: {out.failed.map((g) => g.title.toLowerCase()).join(", ")}.</p>}
      <h2>Safety gates</h2>
      <div className="panel">{gates.map((g) => <GateRow key={g.key} g={g} />)}</div>
      {ranked && (
        <>
          <div className="bar">
            <h2 style={{ margin: 0 }}>Health checks</h2>
            <div className="tabs">
              <Link href={`/token/${mint}`} aria-current={view === "24h" ? "page" : undefined}>24 hours</Link>
              <Link href={`/token/${mint}?view=6h`} aria-current={view === "6h" ? "page" : undefined}>6 hours</Link>
            </div>
          </div>
          <div className="panel">
            {ranked.checks[view].map((c) => (
              <div className="item" key={c.key}>
                <span className={`mark ${c.points === 0 ? "no" : ""}`}>{c.points} / {c.max}</span>
                <div>
                  <strong>{c.title}</strong>
                  {c.why}
                  <br />
                  <small>Rule: {c.rule}. Source: {c.field}</small>
                </div>
              </div>
            ))}
          </div>
          <p className="note">Safety and holder data checked {ranked.info.checkedAt.slice(0, 16).replace("T", " ")} UTC.</p>
        </>
      )}
    </>
  );
}

function GateRow({ g }: { g: Gate }) {
  return (
    <div className="item">
      <span className={`mark ${g.pass === false ? "no" : g.pass === null ? "na" : ""}`}>{g.pass === false ? "Fail" : g.pass === null ? "Unknown" : "Pass"}</span>
      <div>
        <strong>{g.title}</strong>
        Value: {g.value}
        <br />
        <small>Rule: {g.rule}. Source: {g.field}</small>
      </div>
    </div>
  );
}
