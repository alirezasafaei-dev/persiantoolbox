# Contract and writing downloads

The release builds on the credit settlement changes in #422. It uses the current API and database schema. It introduces no price changes, new plan durations, top-up checkout or new payment provider.

## Contract flow

- Rental lease uses the existing lease-agreement product. Construction work uses construction-contractor. Each clean legal export costs two credits. The existing same-product retry window still applies.
- Check the current step before advancing. Check all editable values, the selected clause details and the disclaimer before export. An incomplete draft can be saved locally, but it cannot be downloaded or charged.
- The signing date defaults to the current Tehran civil day and can differ from the start date. Native date inputs use Gregorian dates. The renderer labels the calendar. National ID validation checks format and checksum only and does not establish identity.
- The two wizards persist only when the user explicitly saves on this browser. Loading restores the original record identifier. Deletion removes the stored copy. Invalid or unavailable storage must produce a visible error and must not overwrite previously saved records.
- Preview, watermarked TXT/PDF and clean PDF/Word use the same local text. The server sees a product identifier and reservation settlement, never the entered contract. The client confirms after handing the generated file to the browser. The browser does not disclose whether the user keeps the downloaded file. A local generation failure cancels the exact reservation.

## Writing and pricing

Watermarked copy and TXT stay free. A free account cannot run a restored strict-mode draft without first selecting a free mode. Clean copy, TXT and Word use one credit. Clipboard failure cancels the reservation. Price cards, FAQ and the upgrade dialog describe three credits and the one- or two-credit cost. The unimplemented top-up checkout is not offered for sale.

## Reproduction and acceptance

Run the repository gates and the Chromium suites in `tests/e2e/persian-writing.spec.ts` and `tests/e2e/generic-paid-exports.spec.ts`. Check the downloaded files and actual clipboard. Include the cases with missing fonts, denied authorization, storage failures and invalid input. Inspect the visible date order in a PDF reader and Word as well as the text. A single RTL run in Word can reverse year and day even when the XML text looks correct.

For the opt-in PostgreSQL cases use the isolated database described in [credit settlement](credit-quota-period-settlement.md). Set the application database to the same loopback fixture and supply a disposable signing secret only to the local process. No checkout is involved. Expect one two-credit confirmation for a contract and its permitted retries, then a one-credit confirmation for writing. The balance is zero and two of three daily exports have been consumed. Remove only the test-owned rows.

Roll back via the standard previous-slot procedure. Keep the existing ledger, local drafts and confirmed payments. Do not retry a payment or overwrite any user's credits as part of rollback.
