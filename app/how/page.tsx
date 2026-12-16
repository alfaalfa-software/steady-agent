import { infoGates, poolGates, runChecks, type Info, type Pool } from "@/lib/rules.ts";

export const metadata = { title: "How scoring works | Steady" };

// The rule texts come from the scoring code itself, so this page cannot drift from it.
const none = { "24h": null, "6h": null };
const pool: Pool = { mint: "", symbol: "", name: "", image: null, pool: "", reserve: 0, fdv: null, createdAt: null, vol: none, buys: none, sells: none, buyers: none, sellers: none, change24h: null };
const info: Info = { honeypot: null, mintAuthority: null, freezeAuthority: null, top10: null, gtScore: null, checkedAt: "" };

export default function How() {
  const gates = [...infoGates(info), ...poolGates(pool)];
  const checks = runChecks(pool, info, null, "24h");
  return (
    <>
      <h1>How scoring works</h1>
      <p className="lead">
        Every rule is a fixed number and every value comes from CoinGecko. No AI decides anything. The lines are a first guess and may be tuned once.
      </p>
      <h2>Five safety gates</h2>
      <p className="note">
        A token that fails one is left out. CoinGecko often answers &quot;unknown&quot; for the honeypot flag, even for very well-known tokens, so unknown is shown as a note and does not exclude a token.
      </p>
      <div className="panel">
        {gates.map((g) => (
          <div className="item" key={g.key}><span className="mark">Gate</span><div><strong>{g.title}</strong>{g.rule}<br /><small>{g.field}</small></div></div>
        ))}
      </div>
      <h2>Eight health checks, 100 points</h2>
      <div className="panel">
        {checks.map((c) => (
          <div className="item" key={c.key}><span className="mark">{c.max}</span><div><strong>{c.title}</strong>{c.rule}<br /><small>{c.field}</small></div></div>
        ))}
      </div>
      <p className="note">The 6-hour view uses 6h volume and trades, with those lines cut to a quarter. The other checks stay the same.</p>
      <h2>Where tokens come from</h2>
      <p className="note">
        The 100 busiest and 100 trending Solana pools on CoinGecko, refreshed every 2 hours when someone visits, plus a short fixed list of well-known tokens.
        For each token only its deepest pool in those lists is judged. Stablecoins, wrapped coins and staked SOL are skipped.
      </p>
    </>
  );
}
