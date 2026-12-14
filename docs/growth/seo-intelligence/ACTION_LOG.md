# Action log

Use the [current execution queue](CURRENT_STATUS.md), [December evidence](2026-12-13.md) and [measurement windows](RELEASE_MEASUREMENT.md). The November snapshot below and its JSON files are historical.

## November checkpoint

- 2026-11-27 — Revalidated live SHA and official release history. Pulled direct final Search Console and GA4 slices. Recorded weighted drivers, crawl progress, the PDF release boundary and the missing conversion flow. Created the first dated GitHub checkpoint.
- Historical [next actions](reports/2026-11-27/NEXT_ACTIONS.md).

## 2026-12-12

- **PT-SEO-008 / [#312](https://github.com/alirezasafaei-dev/persiantoolbox/pull/312) · MEASURING.** The date-difference description shipped in `532ac0f6`. Mobile and desktop Chromium verified the description, canonical, HTML guide and a 10-day calculation. The settled 28-day non-brand mobile baseline through December 10 is retained in the private owner report. Check the crawl and search result after seven days. Compare 28 finalized days beginning after the updated description is first observed. Search Console follow-up from this checkout returned HTTP 403.
- **PT-PRODUCT-DATE-EARLY-INPUT · VALIDATING.** The [date difference tool](https://persiantoolbox.ir/date-tools/date-difference) displayed dates typed before hydration without producing a result. Both viewport tests failed on the live build with script downloads held and passed on the standalone candidate. The tests verify Persian and Arabic numerals, calculation without re-entry and reset when switching calendars. The full early-input browser suite passed all six checks. The production build and standalone smoke passed. After release, repeat the slow-script scenario against the public URL.
- **PT-SEO-FONT-RENDER / [#315](https://github.com/alirezasafaei-dev/persiantoolbox/pull/315) · VALIDATING.** Retargeted the existing draft to `main` after its dependency was merged. The four public fonts respond with HTTP 200 and a WOFF2 signature. The integrated patch passed 42 focused tests, scoped lint and formatting, a production build and standalone smoke. The claim to verify after release is crawler access for those four URLs. Measure indexing separately.
- **#301 · RELEASED.** The [PDF changes](https://github.com/alirezasafaei-dev/persiantoolbox/pull/301) shipped at `a1412297` before #312. Physical-device acceptance and field search performance remain open. **#347 · BLOCKED.** The [payment follow-up](https://github.com/alirezasafaei-dev/persiantoolbox/pull/347) remains a draft. The gateway-dependent investigation resumes with a verified response or fresh technical evidence.
