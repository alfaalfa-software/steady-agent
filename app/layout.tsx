import type { Metadata } from "next";
import { Hanken_Grotesk } from "next/font/google";
import Link from "next/link";
import { SKEPTIC } from "@/components/Bits";
import "./globals.css";

const font = Hanken_Grotesk({ subsets: ["latin"], variable: "--font" });

export const metadata: Metadata = {
  title: "Steady: Solana tokens ranked by health checks",
  description: "Which Solana tokens pass the most health checks today, with the CoinGecko number behind every point. Research, not advice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>
        <header className="top wrap">
          <Link href="/" className="brand">Steady</Link>
          <nav>
            <Link href="/">Ranking</Link>
            <Link href="/excluded">Excluded</Link>
            <Link href="/how">How scoring works</Link>
            <a href={SKEPTIC} target="_blank" rel="noreferrer">Skeptic ↗</a>
          </nav>
        </header>
        <main className="wrap">{children}</main>
        <footer className="wrap foot">
          <span>Research tool, not investment advice.</span>
          <span>
            Powered by <a href="https://www.coingecko.com/en/api/">CoinGecko API</a>. On-chain data by{" "}
            <a href="https://www.geckoterminal.com/">GeckoTerminal</a>.
          </span>
        </footer>
      </body>
    </html>
  );
}
