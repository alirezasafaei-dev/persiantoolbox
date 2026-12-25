# Credit quota boundary and settlement correctness

This repair builds on the integrated paid-tool compatibility candidate 7f5352fed5657d037afca777644b3dc1df29062c. Annual checkout remains disabled until the compatible release is verified and separately activated.

## Existing policy preserved

- Daily and monthly usage resets at Tehran midnight and the Gregorian calendar month start, respectively; one clean export counts as one daily export and costs the existing product credit amount (1 or 2).
- Existing trial and pack-3 limits and 30-minute retry window are unchanged here. Separate correctness issue: advertised one-time pack-3 (3 credits/30 days) and signup gift (1 credit/7 days) currently inherit the calendar-month reset, and can revive across month boundaries. Entitlement-cycle handling must be addressed separately without retroactive edits.
- No change to prices, plan eligibility, product allowlist, subscription duration, top-up policy. No schema migration or production balance rewrite.

## Implementation and safety

- Stable, integer Tehran epoch anchors use Intl timezone conversion, independent of host timezone or request milliseconds. Balance row locking, owner lock for active plan lookup, first-use conflict-safe insert, and single transaction protect reset/debit/ledger creation. Clock sampled after lock; a stored future period fails closed.
- Cancellation/expiry only decrements the original reservation's period (monthly and daily checked separately); legacy sub-second reset markers in the same period are supported. Initial signup gift reservation cannot refund a subsequent paid monthly allowance if its original trial interval and absence of an earlier paid entitlement prove the transition. Unknown old zero anchors are not guessed.
- Stale 10-minute reservations reconcile lazily on the authenticated account's balance/reserve path, in batches of at most 50, skip locked ongoing settlements. Status and refunds commit together. Current-period counters are not changed for older-period reservations. No global cleanup runs automatically.
- Concurrent reserve denial returns a normal 409 instead of a generic server error. No actual provider / source content is sent.

## Reproduction and tests

Disposable PostgreSQL loopback 54341 pt_credit_fixture uses existing base schema (scripts/db/schema.sql) plus the existing credit table migration. Keep fixture separate from payment test DB at 54339. Tests reproduce original bugs against base: .201ms drift reset 5/3 usage to 0; old-month cancellation deducted 2 credits and daily use from the new period; direct successive reserves after a boundary persisted only 1 of 2 debits. New tests cover exact stable month/day boundaries with multiple host TZs, concurrent owner/row lock, first insert, daily quota, period-aware cancellation/expiry, trial→paid transition, bounded account-only stale cleanup, and denied/successful token API. No customer data or provider calls.
