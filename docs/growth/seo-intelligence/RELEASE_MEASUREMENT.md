# Release measurement

| Change                                                                                                | Public release (UTC)                                       | Landing path                     | Earliest meaningful comparison                                                     | 7 / 14 / 28-day results |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------- | ----------------------- |
| [#298](https://github.com/alirezasafaei-dev/persiantoolbox/pull/298) Invoice search intent            | 2026-11-21, SHA `d31c5b9c7f2e6746afbc31c56d95623d7b47bca1` | `/tools/invoice-generator`       | Once final data covers 2026-12-05 for the planned 14-day window                    | PENDING_MEASUREMENT     |
| [#304](https://github.com/alirezasafaei-dev/persiantoolbox/pull/304) Certificate title and breadcrumb | 2026-11-27, SHA `62e26a0f0fba754d04302b41460b514d195abc44` | `/career-tools/work-certificate` | Nov 27 post-release crawl observed at 17:50 UTC. Earliest comparison through Dec 4 | PENDING_MEASUREMENT     |
| [#305](https://github.com/alirezasafaei-dev/persiantoolbox/pull/305) Letter field labels              | 2026-11-27, SHA `897ae74b8ec401a0db0c88cbbe0e0c45820d66dd` | `/writing-tools/formal-letter`   | When verified completion instrumentation has 7 finalized days                      | PENDING_MEASUREMENT     |

Baselines use the previous and current matched property windows in [Metrics](metrics-summary.json). Freeze a matched, URL-level reference before grading impact. Report organic changes separately from functional verification.

## Sitemap freshness correction

[PR #307](https://github.com/alirezasafaei-dev/persiantoolbox/pull/307) deployed `55373bc4fc0481238a1f48bd5256a88f532a61e0`. [Strict production verification](https://github.com/alirezasafaei-dev/persiantoolbox/actions/runs/46078794473) completed at 23:10 UTC on 2026-11-27. The affected routes are address conversion, invoice, work certificate and formal letter. The four URLs remain self-canonical and the sitemap now gives their verified substantive update dates. The hypothesis is improved freshness accuracy. Use the URL aggregates in [Metrics](metrics-summary.json) as the observational baseline. Track the first observed crawl per URL, then compare 7, 14 and 28 settled days starting on the following full day. Status PENDING_MEASUREMENT.

## 13 December update

Date difference had an observed Google crawl on 2026-12-13 at 14:04:18 UTC, after the [release containing the latest date change](https://github.com/alirezasafaei-dev/persiantoolbox/actions/runs/49007234762) but before #377. URL Inspection reports the latest crawl and cannot prove the first crawl. Use Dec 14–20, Dec 14–27 and Dec 14–Jan 10 as provisional Pacific windows for that date change only. For the current release wait for a new confirmed crawl, then start with the following complete Pacific day. Compare equal preceding windows excluding the transition day. Flag other releases and changes in query mix.

Final data ended Dec 11. Invoice (Nov 8–21 vs Nov 22–Dec 5) gained clicks with lower CTR. Certificate (Nov 14–27 vs Nov 28–Dec 11) gained clicks and CTR. Both reference periods include transition dates. Treat these comparisons as descriptive. Keep page, query and device dimensions consistent within each comparison. Device totals did not reconcile to the unsegmented date page. Do not extrapolate hidden queries or claim conversions.

For each future approved release record its SHA and route, inspect the selected canonical and crawl date, then refresh settled 7, 14 and 28 full days. Measure successful outputs and confirmed deliveries separately from search clicks.
