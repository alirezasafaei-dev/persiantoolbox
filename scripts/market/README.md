# Attributed Tehran rates

Only the server renders [Nerkhsanj](https://nerkh.jahankhahan.shop/) declarations on /market and /market/gold-prices. See the [provider documentation](https://nerkh.jahankhahan.shop/developers) and [terms](https://nerkh.jahankhahan.shop/terms/). Keep the visible name and link. The two positive integer fields rates.dollar and rates.gold are already in toman. The clock describes a feed change. Neither a per-instrument timestamp nor a cash selling price is established. Public API redistribution is outside this permission.

## Operation

Leave IRAN_DECLARED_RATES unset or false by default. Enable only on an approved runtime with IRAN_DECLARED_RATES=true and REDIS_URL. Point every worker, slot and probe at one persistent, non-evicting Redis database. Do not mix independent stores or run older probes. The fixed SET NX EX reservation lasts 75 seconds including failed reads. No Redis reservation means no upstream read. Do not flush locks. Keep fetching disabled for at least 75 seconds after a store reset or migration. The shared cache contains only validated fields. No browser polling, scheduler or public route is added.

A request can refresh the display. A timed feed becomes outdated at ten minutes. A valid date with an explicitly empty clock represents a closing session through the end of the second following Tehran calendar day. A missing time field is a malformed response. Each failed or absent instrument retains its own original receipt and is immediately marked outdated. Without refresh, an open page marks values outdated after 90 seconds. All items disappear within 24 hours of their last successful receipt, or earlier at 24 hours from a timed feed change or the session limit. Reload to retrieve a new value.

To roll back, disable the flag on all workers through the normal environment rollout. Confirm the original unavailable panel returns. No database migration or cache deletion is needed.

## Verification

Run `pnpm exec vitest run tests/unit/iran-market.test.ts tests/unit/declared-market.test.tsx tests/unit/market-dashboard-quotes.test.tsx`. Test the disabled build with tests/e2e/iran-market.spec.ts and tests/e2e/market-quotes.spec.ts. Only against an isolated enabled server, set PLAYWRIGHT_TEST_BASE_URL and VERIFY_DECLARED_RATES=true and run `pnpm exec playwright test tests/e2e/declared-market.spec.ts --project=chromium --workers=1`. Never seed a shared production store with test data.

The optional private CLI `pnpm exec tsx scripts/market/collect-iran.ts --internal-probe` requires the same Redis reservation. It emits private diagnostic JSON only, never the display cache. Exit 0 means both numeric candidates, 3 partial, 1 unavailable or rate limited, 2 missing argument. Do not retry tightly.
