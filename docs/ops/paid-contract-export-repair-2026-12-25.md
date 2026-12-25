# Paid contract export repair — 2026-12-25

Base: `b56d0de37fa621062e3a72e0d1d0144229d05f35`, verified on public version and main before work.

## Scope and evidence

- The five already-metered contracts (employment, lease-agreement, sale-agreement, salon-contract, vehicle-sale) defaulted to non-premium on their public pages. Restore the existing authenticated subscription hook. The export-token endpoint, pricing, credit tariff and payment logic are unchanged.
- Direct PDF previously opened an asynchronous popup after reservation; a blocked popup could be silently treated as success. Use the existing local Persian-font PDF renderer, preserving headings, field values, legal clauses and signature spaces.
- Word previously rendered an incomplete independent field projection and omitted clauses. Generate editable RTL DOCX from the same inert HTML reviewed by the user. Preserve signature images locally. Restore custom clauses in a saved property-sale draft and autosave their edits.
- Serialize paid PDF/Word clicks, keep free gates and disclaimer, request the exact existing product token before export, confirm successful generation and cancel failed generation. No new plan, payment, credit policy, server upload, external image request or customer record.

## Verification

- Before: five subscription acceptance tests failed because PDF/Word were locked; all five Word payloads omitted the fabricated custom clause.
- After: 20 focused tests passed, including five real PDF and DOCX pairs, five free gates, five rejected reservations and five font-failure cancellations. DOCX ZIP/XML inspected for the fabricated custom clause; PDFs parsed with pdf-lib.
- Local standalone Chromium: five contracts × desktop and mobile viewport = 10 journeys, each producing real PDF (2 pages) and editable DOCX, with mocked existing subscription/token endpoints and two confirmations. A separate lease journey verified a local synthetic PNG signature was present in the DOCX media. No real customer data, payment, credit or account change. Physical mobile: NOT_RUN.
- Typecheck, local-first gate, production build, contracts, full lint (zero errors) and canonical standalone smoke (11 routes, 189 PDF assets) passed. Broad test suite: 2,671 passed, 20 skipped, two 5-second Windows concurrency timeouts (Git-sync and feature-flag audit); both files passed in isolated rerun (101 tests). No test or timeout was weakened.
- Production release and actual customer confirmation: NOT_RUN. Do not ask a customer to send the contract contents. Diagnose the exact route and format via support instead.

## Remaining separate lane

The generic rental-lease and construction-contractor wizard currently has a hard-coded free premium gate and no registered product in the existing export-token allowlist. Its free PDF renderer also uses a non-Persian standard font. Do not remove the gate or map new products to arbitrary billing identifiers. These two routes require a separate approved product/access decision and their own Arabic-script download acceptance. This patch only restores the five products already configured for paid export.
