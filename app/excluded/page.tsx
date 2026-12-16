import Link from "next/link";
import { connection } from "next/server";
import { ago, LoadError, TokenImg } from "@/components/Bits";
import { getSnapshot } from "@/lib/snapshot.ts";

export const maxDuration = 60;
export const metadata = { title: "Excluded tokens | Steady" };

export default async function ExcludedPage() {
  await connection();
  let snap;
  try {
    snap = await getSnapshot();
  } catch (e) {
    return <><h1>Excluded tokens</h1><LoadError error={e} /></>;
  }
  return (
    <>
      <h1>Excluded tokens</h1>
      <p className="lead">
        {snap.excluded.length} tokens were busy or trending but failed a safety gate, so they are not ranked. Updated {ago(snap.updatedAt)}.
      </p>
      <h2>Why each one was left out</h2>
      <div className="panel">
        {snap.excluded.map(({ pool, failed }) => (
          <div className="ex" key={pool.mint}>
            <TokenImg src={pool.image} />
            <div className="name"><Link href={`/token/${pool.mint}`} prefetch={false}>{pool.symbol}</Link></div>
            <div className="why">{failed.map((g) => <div key={g.key}>{g.rule}: <strong>{g.value}</strong></div>)}</div>
          </div>
        ))}
      </div>
    </>
  );
}
