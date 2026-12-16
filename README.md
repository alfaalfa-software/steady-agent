# Steady

Solana tokens ranked by health checks. A token must pass five safety gates, then earns up to 100 points on eight checks. Every point shows the CoinGecko value and the rule behind it. Research tool, not investment advice.

For the case against any token, each one links to [Skeptic](https://skeptic-agent.vercel.app).

## Run it

Needs Node 22 and a free CoinGecko Demo key.

1. `npm install`
2. Copy `.env.example` to `.env` and fill in `COINGECKO_DEMO_KEY`
3. `npm run dev`

`npm test` runs the rule tests.

## How it works

- `lib/rules.ts`: gates, checks and thresholds. Pure functions, no AI.
- `lib/coingecko.ts`: CoinGecko onchain endpoints, cached (pool lists 2 hours, token info and daily candles 24 hours) and kept under the Demo plan's per-minute limit.
- `lib/snapshot.ts`: puts it together. Lookups that do not fit in one minute wait for the next visit.

No database. The key lives only in environment variables.
