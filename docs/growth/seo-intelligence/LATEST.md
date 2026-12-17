# PersianToolbox SEO intelligence checkpoint

Use the [current execution queue](CURRENT_STATUS.md), [December evidence](2026-12-13.md) and [measurement windows](RELEASE_MEASUREMENT.md). The November snapshot below and its JSON files are historical.

## November checkpoint

- Report timestamp `2026-11-27T23:11:52.635Z`.
- Final Search Console cutoff `2026-11-25` (Pacific time), Domain property and Web search.
- Comparison `2026-10-01 to 2026-10-28` versus `2026-10-29 to 2026-11-25`.
- Analysis and initial crawl source SHA `897ae74b8ec401a0db0c88cbbe0e0c45820d66dd`.
- Latest verified production `55373bc4fc0481238a1f48bd5256a88f532a61e0`.

Search Console final Web data through **2026-11-25** shows **1,314 → 2,718 clicks** across equal 28-day periods. Impressions rose from 37,823 to 117,382 and CTR fell from 3.47% to 2.32%. The largest individual gains were market API documentation (+233), national ID validation (+226) and check penalty (+100). GA4 observed 751 sessions versus 511. A conversion or revenue lift cannot be measured with the present event coverage.

The user-specified overlapping email-date windows returned **1,837 → 2,619 clicks** (+782). The outgoing nine days had 515 clicks and the incoming nine days had 1,297. The email headline itself was not re-read.

Lower aggregate CTR and a 55-click reduction from other hosts offset part of the growth. The private 28-day comparison covered 310 visible pages and 2,397 visible queries in the current period. The completed crawl verified HTTP 200, indexability directives and canonical URLs for all 480 sitemap entries. Seventeen pages have no H1 in the initial HTML or the rendered mobile viewport.

Completed direct extraction, verified production and created this reporting checkpoint. There were 34 open PRs in the inventory. The active PDF work remains held in Draft #301. See the PR dispositions in [Current status](CURRENT_STATUS.md). Invoice and certificate SEO effects require settled post-release data. Conversion measurement is blocked on event coverage. The four-tool sitemap correction passed live acceptance after [PR #307](https://github.com/alirezasafaei-dev/persiantoolbox/pull/307). See [current status](CURRENT_STATUS.md), [evidence](EVIDENCE_INDEX.md), and [next actions](reports/2026-11-27/NEXT_ACTIONS.md).

## Dated reports

- [Executive summary](reports/2026-11-27/EXECUTIVE_SUMMARY.md)
- [SEO growth analysis](reports/2026-11-27/SEO_GROWTH_ANALYSIS.md)
- [Technical SEO audit](reports/2026-11-27/TECHNICAL_SEO_AUDIT.md)
- [Content and intent audit](reports/2026-11-27/CONTENT_AND_INTENT_AUDIT.md)
- [Conversion and revenue](reports/2026-11-27/CONVERSION_AND_REVENUE.md)
- [Release correlation](reports/2026-11-27/RELEASE_CORRELATION.md)
- [Implementation report](reports/2026-11-27/IMPLEMENTATION_REPORT.md)
- [Quality evidence](reports/2026-11-27/QUALITY_GATE_EVIDENCE.md)
- [Next actions](reports/2026-11-27/NEXT_ACTIONS.md)

## Machine-readable handoff

- [Metrics](metrics-summary.json)
- [Opportunities](opportunities.json)
- [Execution status](execution-status.json)
