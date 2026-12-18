# Domestic quote probe

Internal evaluation only. No job is installed. No site component, public endpoint or fallback reads this output.

An isolated scheduler can invoke `pnpm exec tsx scripts/market/collect-iran.ts --internal-probe` once per permitted observation. Use a single worker, respect the provider's fair-use limits, and do not retry an outage in a tight loop. Capture stdout privately as one JSON record per run. Exit 0 means both numeric candidates were acquired, 3 means a partial observation, 1 means unavailable and 2 means the explicit probe argument is missing. Never promote stdout to a public cache.

Use the [documented JSON](https://nerkh.jahankhahan.shop/developers) and review the [terms](https://nerkh.jahankhahan.shop/terms) before any use. Retain the [Nerkhsanj attribution](https://nerkh.jahankhahan.shop/) in any authorized source and method section. No HTML scraping, redirects or secondary feeds.

The feed's dollar and gold fields are candidates for the Tehran open-market USD banknote selling price and one gram of 750 fineness gold. Verify both definitions, toman units and whether the envelope time applies to each quote during open trading. A fetch time cannot supply a missing quote clock. Ten minutes is a conservative internal diagnostic threshold. A recent observation still has unverified recency. A missing clock leaves the date only. Even a dated last-reported value needs explicit display rights and reliable quote semantics. Keep publication off until these are evidenced. Public API redistribution requires separate permission.

Offline tests use synthetic fixtures with `pnpm exec vitest run tests/unit/iran-market.test.ts`.
