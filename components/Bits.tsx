import type { Check } from "@/lib/rules.ts";

export const SKEPTIC = (process.env.SKEPTIC_URL || "https://skeptic-agent.vercel.app").replace(/\/+$/, "");
export const skepticToken = (mint: string) => `${SKEPTIC}/token/${mint}`;

/** One segment per check, as wide as the points it is worth, filled by the points earned. */
export function Level({ checks }: { checks: Check[] }) {
  return (
    <div className="level" role="img" aria-label={checks.map((c) => `${c.title} ${c.points} of ${c.max}`).join(", ")}>
      {checks.map((c) => (
        <i key={c.key} style={{ flexGrow: c.max, flexBasis: 0 }} title={`${c.title}: ${c.points} of ${c.max}. ${c.why}`}>
          <b className={c.points < c.max ? "part" : ""} style={{ width: `${(c.points / c.max) * 100}%` }} />
        </i>
      ))}
    </div>
  );
}

export function TokenImg({ src }: { src: string | null }) {
  return src ? <img className="img" src={src} alt="" loading="lazy" /> : <span className="img" />;
}

export function LoadError({ error }: { error: unknown }) {
  console.error(error);
  return <div className="panel empty">The CoinGecko data could not be loaded right now. Please try again in a minute.</div>;
}

export function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? "just now" : m < 90 ? `${m} min ago` : `${Math.round(m / 60)} hours ago`;
}
