# Credit quota boundary and settlement correctness

This repair builds on the integrated paid-tool compatibility work. The separate annual checkout rollout controls annual orders.

## Existing policy preserved

- Daily usage resets at Tehran midnight. Recurring plans reset monthly usage at the Gregorian calendar month start in Tehran. Each new clean export counts once toward the daily limit and consumes its configured cost of one or two credits. The existing 30-minute same-product retry rule is unchanged.
- The signup gift and three-credit pack retain their consumption across month boundaries. The grant starts at the active subscription start. For prepaid extensions of the same pack, only an in-range delivery record with a completed payment, matching account, subscription and plan advances this start. Future subscriptions cannot be used early.
- No change to prices, plan eligibility, product allowlist, subscription duration, top-up policy. No schema migration or production balance rewrite.

## Implementation and safety

- Stable, integer Tehran epoch anchors use Intl timezone conversion, independent of host timezone or request milliseconds. Balance row locking, owner lock for active plan lookup, first-use conflict-safe insert, and single transaction protect reset/debit/ledger creation. Clock sampled after lock; a stored future period fails closed.
- Cancellation/expiry only decrements the original reservation's period (monthly and daily checked separately); legacy sub-second reset markers in the same period are supported. Initial signup gift reservation cannot refund a subsequent paid monthly allowance if its original trial interval and absence of an earlier paid entitlement prove the transition. Unknown old zero anchors are not guessed.
- Stale 10-minute reservations reconcile lazily on the authenticated account's balance/reserve path, in batches of at most 50, skip locked ongoing settlements. Status and refunds commit together. Current-period counters are not changed for older-period reservations. No global cleanup runs automatically.
- Concurrent reserve denial returns a normal 409 instead of a generic server error. No actual provider / source content is sent.
- The first balance read under the existing lock converts old one-time calendar markers. It preserves applicable counters and counts current reserved and confirmed costs as a lower bound. Cancelled and expired rows are excluded. Existing payment, subscription and transaction records are retained. The existing free-form export type distinguishes new clean trial reservations from paid ones even when they share a timestamp.
- Confirmation and cancellation lock the same owner-scoped reservation. Repeating the successful action is idempotent. Opposite, expired, unknown and foreign actions return a conflict. An expired hold releases its cost only once. The browser retries an uncertain settlement once using the same reservation. Signing failure releases the reservation or leaves it for stale cleanup during a database outage.
- The account view shows remaining credits and the separate daily count. Unknown or inconsistent data shows a retry action. The credit API returns a private, non-cacheable response without exposing database errors.

## Reproduction and tests

Disposable PostgreSQL loopback 54341 pt_credit_fixture uses existing base schema (scripts/db/schema.sql) plus the existing credit table migration. Keep fixture separate from payment test DB at 54339. Tests reproduce original bugs against base: .201ms drift reset 5/3 usage to 0; old-month cancellation deducted 2 credits and daily use from the new period; direct successive reserves after a boundary persisted only 1 of 2 debits. New tests cover exact stable month/day boundaries with multiple host TZs, concurrent owner/row lock, first insert, daily quota, period-aware cancellation/expiry, trial→paid transition, bounded account-only stale cleanup, and denied/successful token API. No customer data or provider calls.

On the previous release, spending the gift and the full pack before Tehran midnight on December 31 and checking after midnight incorrectly made another export available in both cases. The new PostgreSQL cases also cover a partial pack, competing requests for the last credit, an early renewal, malformed coverage, cancelled reservations across periods and the unchanged recurring control.

The opt-in Playwright test `tests/e2e/credit-settlement-postgres.spec.ts` requires the local standalone build, the same dedicated credit fixture in both database variables, and an ephemeral local signing secret. It uses synthetic records and blocks off-origin requests. It drops a confirmation response after the server commits, checks real files and compares the resulting balance with the ledger.

## Release and rollback

Use the official production workflow with its fresh verified backup. No migration or backfill is required. The previous application can read the same schema. A rollback restores the old calendar bug, so recheck pending holds and affected grant counters before resuming new exports. Preserve the ledger and investigate discrepancies per account. Do not replay payments, issue replacement credits or overwrite production balances as a rollback step.
