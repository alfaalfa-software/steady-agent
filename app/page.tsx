import Link from "next/link";
import { Suspense } from "react";
import { ago, Level, LoadError, SKEPTIC, skepticToken, TokenImg } from "@/components/Bits";
import { ageDays, days, ESTABLISHED, usd, type View } from "@/lib/rules.ts";
import { byScore, getSnapshot } from "@/lib/snapshot.ts";

export const maxDuration = 60;

type Params = Promise<{ view?: string; tab?: string }>;

export default async function Home({ searchParams }: { searchParams: Params }) {
  const q = await searchParams;
  const view: View = q.view === "6h" ? "6h" : "24h";
  const big = q.tab === "established";
  const href = (v: View, b: boolean) => {
    const s = new URLSearchParams({ ...(b && { tab: "established" }), ...(v === "6h" && { view: "6h" }) }).toString();
    return s ? `/?${s}` : "/";
  };
  return (
    <>
      <h1>Solana tokens that pass the most health checks</h1>
      <p className="lead">
        This is research, not investment advice. A high score only means a token passes more checks than the others today.
        For the case against any of them, ask <a href={SKEPTIC} target="_blank" rel="noreferrer">Skeptic</a>.
      </p>
      <div className="bar">
        <div className="tabs">
          <Link href={href(view, false)} aria-current={!big ? "page" : undefined}>Newer and smaller</Link>
          <Link href={href(view, true)} aria-current={big ? "page" : undefined}>Established</Link>
        </div>
        <div className="tabs">
          <Link href={href("24h", big)} aria-current={view === "24h" ? "page" : undefined}>24 hours</Link>
          <Link href={href("6h", big)} aria-current={view === "6h" ? "page" : undefined}>6 hours</Link>
        </div>
      </div>
      <Suspense fallback={<div className="panel empty">Checking tokens…</div>}>
        <List view={view} big={big} />
      </Suspense>
      <p className="note">
        Established means a full valuation of at least {usd(ESTABLISHED.fdv)} and a main pool at least {ESTABLISHED.ageDays} days old.
        Each bar has one segment per check, as wide as the points it is worth. <Link href="/how">See every rule</Link>.
      </p>
    </>
  );
}

async function List({ view, big }: { view: View; big: boolean }) {
  let snap;
  try {
    snap = await getSnapshot();
  } catch (e) {
    return <LoadError error={e} />;
  }
  const rows = snap.ranked.filter((r) => r.established === big).sort(byScore(view)).slice(0, 20);
  const todo = [
    snap.waiting.length ? `${snap.waiting.length} tokens are still waiting for their safety check` : "",
    snap.candlesMissing ? `${snap.candlesMissing} scores still miss the 7-day price (up to 5 points)` : "",
  ].filter(Boolean);
  return (
    <>
      <div className="panel">
        {rows.length === 0 && <div className="empty">No token here has passed the safety gates yet.</div>}
        {rows.map((r, i) => (
          <div className="row" key={r.pool.mint}>
            <span className="rank">{i + 1}</span>
            <TokenImg src={r.pool.image} />
            <div className="name">
              <Link href={`/token/${r.pool.mint}${view === "6h" ? "?view=6h" : ""}`}>{r.pool.symbol}</Link>
              <small>{usd(r.pool.reserve)} liquidity, {days(ageDays(r.pool))} old</small>
            </div>
            <Level checks={r.checks[view]} />
            <span className="score">{r.score[view]}</span>
            <a className="ask" href={skepticToken(r.pool.mint)} target="_blank" rel="noreferrer nofollow">Ask Skeptic</a>
          </div>
        ))}
      </div>
      <p className="note">
        Updated {ago(snap.updatedAt)}.{todo.length > 0 && ` ${todo.join(", and ")}. Reload in a minute to see more.`}
      </p>
    </>
  );
}
