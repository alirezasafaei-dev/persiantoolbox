# Product hardening execution queue — 2026-12-25

Coordination: GitHub issue #345. Each package uses one owner, one branch and one PR. Do not start a later publication before acceptance of the account package. For each category, reproduce with the owner's synthetic evidence, preserve existing behavior and data, run unit/integration/browser tests and a production build, verify CI and exact deployed SHA, and check from Iran after approved publication.

Owner-provided attachments are local evidence and should not be copied wholesale into this repository. Verify their contents and use synthetic cases only.

## 1. Account identity and security (active)

- Product readiness report: PersianToolbox-Product-Readiness-Audit-FA.md.
- Security audit dated December 25, PTB-01 through PTB-03 (role-based privileged access, password recovery, and authoritative session revocation).
- Verify registration, email ownership and change, signup gift eligibility, existing account continuity, password changes, device/session management, and phone OTP using independent provider configuration.
- Follow the account rollout runbook. Actual provider activation, production migration, and release are explicit owner approval gates.
- PTB-08 auth rate controls are part of this package, including account rate buckets and trusted proxy header assumptions. Live proxy verification and privileged MFA policy remain acceptance items.

## 2. PDF tools

- Evidence: PersianToolbox-PDF-Audit-Evidence.zip and the December 25 PDF report.
- Fix shared Persian text extraction (extract text, TXT and DOCX), preserving glyph structure, spacing, mixed RTL/Latin, numeric order and lines. Test independent extraction, downloaded TXT/DOCX and Clipboard.
- Fix image conversion loading and ZIP downloads, retained rotation choices, validation for page removal/reorder and Word-to-PDF guide wording/navigation.
- Inspect #409 and previous PDF work for overlap; verify all 16 operational tools with real synthetic source and downloaded artifacts.

## 3. Image tools (after accepted auth and PDF)

- Evidence: PersianToolbox-image-audit-evidence.zip.
- Background removal: reproduce small-file failures; distinguish model loading, networking, memory and processing errors; controls recover after failure; examine local processing and Iran access.
- AI image generator: verify actual FlatAI service and availability, limits and failure text within authorized no-cost testing; no data transfer without consent.
- Compressor: invalidate old results after setting changes, ensure MIME/extension consistency, disclose size increases and offer original when smaller, compute statistics for successful files, reject bad dimensions.
- Format converter: corrupted-file errors, preserve animation or warn before GIF conversion. Independently validate downloaded formats, size, transparency, dimensions and frame count, mobile and desktop.

## 4. Financial tools (critical after the image package)

- Evidence: PersianToolbox-finance-audit.zip, 26 tools. First prioritize insurance split, severance, leave, bonus, retirement, hiring cost, and report/legal PDF mixed-direction numbers. Verify current legal rules and official sources before changing formulas.
- Reconcile payroll/insurance formulas with shared calculation logic where correct; preserve exact units and decimal/negative inputs; independently validate PDF output.
- Follow up with bank comparison truthfulness, stale loan results/copy, inflation edge cases, rent vs purchase, zero-rate loan comparison, purchasing power, invoice bounds, dowry unit, and Persian/Arabic digits.
- Review existing #323/#324 and salary PRs before editing; any legal or financial output claims must have source-backed independent cases.

## 5. Validation, QR, and text

- Validation evidence: PersianToolbox-QR-QA-evidence.zip and the December 25 validation report. Repair QR first and decode downloaded images independently. Then unify normalized input, displayed value and Clipboard for card/IBAN/postcode; handle +98, Persian/Arabic digits, all-zero card, password generator and plate issues. Retest eight tools.
- Text evidence: PersianToolbox-Text-Audit-Evidence.zip and the December 25 text report. Extract Persian/Arabic digits and negative numbers correctly; preserve resume start dates; required cover-letter content; Title/Sentence Case; decimal punctuation sentence counts; invalid postcode handling; preserve paragraph layout and verify signature PNG download. Retest all eight tools with downloaded artifacts and Clipboard.

## 6. Revenue, trust, and general security

- Review #418 and existing paid export fixes; maintain approved pricing/credits and reliable payment fulfillment, receipts and notifications; owner-approved refund/expiry policies.
- PTB-04 HTML output injection and PTB-06 paid export architecture must be addressed with renderer/input/output tests and practical entitlement acceptance. PTB-05 Web Push destination restrictions and safe outbound networking belong to the notification/security package. PTB-07 local draft consent and deletion, PTB-10 monitoring privacy, disabled history and notification truthfulness require product and privacy acceptance.
- Support/contact routes, real owner support contacts, privacy and terms consistency, reset statistics consent. PTB-09 public operational metadata and remaining proxy trust/telemetry checks require verification in their corresponding operational package.

## 7. Growth

- AI details and verified help content, accessible mobile and theme consistency, performance, SEO/GEO, and evidence-based prioritization.
- Excel/CSV only from the independently approved roadmap; use Search Console and comparable real data. No unrelated infrastructure changes.

Earlier date work #403/#419 is already published; verify current state before any release and avoid duplicate implementation. Do not mark the entire program complete while any category, live acceptance or owner gate remains outstanding.
