# Auth identity rollout (2026-12-25)

Scope: PTB-01, PTB-02, PTB-03 and phase-one account identity. No payment, PDF, date-tool, or live configuration migration is authorized by this document.

## Behavior

- Runtime administrative authorization uses the explicit database role only. Inventory the current privileged accounts using a local read-only query and verify the owner's stable account ID out of band before deploying. Never promote an email-allowlisted account automatically.
- Email signup creates a short-lived pending challenge; only successful confirmation with the selected password creates the user and, if eligible, the one-time gift in the same transaction. Existing account IDs, subscriptions, credits, and payment records are retained. The gift eligibility ledger folds Gmail dot/plus aliases without using aliases to merge accounts.
- Login with an existing email/password remains available, including legacy accounts with unknown verification status. Existing users can confirm their address or request a new address with their current password. Email confirmation invalidates existing sessions when an address is confirmed/changed.
- Recovery hashes a 256-bit bearer challenge, stores a 30-minute expiry, verifies one-time use transactionally, and revokes existing database sessions. PostgreSQL is the authoritative session store. Old Redis session entries cannot authorize after the new code is active.
- Mobile OTP is for existing accounts. A verified number is unique, linking/changing requires an authenticated session and the current password, and the OTP has a five-minute lifetime and at most five attempts. Mobile-only signup and SMS login for privileged roles are disabled. The owner must approve a dedicated provider template and pilot destination.
- Security events and test deliveries are durable database requests. A test-email response of 202 means queued, and the authenticated status endpoint reports delivery state. Worker jobs retry only within their documented lease and limit. SMTP acceptance is not evidence that the recipient opened or received the message.

## Activation gate

1. Confirm the target PR, CI, live commit, and complete migration diff. Verify current admin role assignments and owner access. Review the existing session/cache rollback risk.
2. Take and verify an encrypted/protected database backup. Rehearse restoring it to a disposable database. Apply the additive migration ONLY after explicit approval and with production provider flags disabled. No existing records are removed or re-keyed. A synthetic PostgreSQL backup and restore rehearsal matched the user, subscription and payment row counts. Run the preflight and migration with the normal release workflow.
3. Configure a separate non-login OS service account for the PersianToolbox mail/SMS worker. The Next.js process only needs the enabled flags and approved test destination settings; it must not receive the Gmail password or SMS API key. Keep provider material outside the checkout, build environment, app settings, logs, and admin UI.
4. Use systemd credentials (or an equivalent protected runtime secret mechanism) to hand the worker a raw password file, SMS API key file, and database connection credential. The original owner-managed env file remains root-only. Extract the known approved password field into a dedicated root-only credential file without displaying the value, sourcing untrusted shell content, or copying it into the project. Set explicit file permissions 0600 and use LoadCredential to read the file as the worker's UID. Restrict its DB role to the necessary account read, challenge and queue tables, including the row-lock permission required for password-reset issuance. Do not grant the worker access to payment or customer document tables.
5. The worker entrypoint is scripts/process-password-recovery.ts. Review the service, timer and optional SMS drop-in examples under ops/systemd; run pnpm auth:worker:build from the exact release and install the resulting standalone worker bundle in a dedicated protected directory, separate from the application release. Substitute the verified bundle and private runtime paths on the host. The Next.js process does not load the worker credentials. A timer should invoke the same immutable release as the application and prevent overlapping executions. Configure only the selected provider. Start with PT_AUTH_DELIVERY_MODE=test and one owner-approved test email/phone; other recipients are rejected at the request and provider boundaries. Never set production delivery mode while conducting a pilot.
6. Confirm independently the SMTP acceptance and inbox arrival, then complete reset, signup, email change, session revocation and phone linking/login with synthetic accounts. Validate the dedicated template, response, and handset delivery. Enable general delivery only with separate explicit owner authorization.
7. Monitor job backlog, failure counts, and auth responses with aggregate data. Never print bearer challenges, customer email/phone, cookies, password hashes, provider errors, or API URLs containing a provider key. Test canaries with synthetic values only.

## Rollback

Keep the additive tables and existing identities intact. Stop the worker and disable both provider flags first. If an application rollback is necessary, remember that the previous release has email-based authorization and trusts Redis sessions; it must not be re-exposed as an authenticated service without the P0 guards. Coordinate an approved forward fix or temporarily disable affected auth/admin surfaces. Do not restore the entire production database over new customer activity. Only restore after explicit incident approval and verified recovery point. Old challenge tables, if present, must be inspected without reading token contents and invalidated through an approved migration.

## Required acceptance

- Separate PostgreSQL migration, idempotency, concurrent challenge consumption, invalid/expired codes, approved uniqueness, old session invalidation, same-account changes, gift deduplication, and preservation of payment/subscription IDs.
- Real Chrome at 320, 360, 390, desktop, light/dark. Actual provider delivery only to approved test destinations.
- Schema compatibility below new code and legitimate role-based admin access.
- MFA enrollment/recovery policy for admins and the legacy hashed-session migration require separate owner-reviewed acceptance; no password-only privilege is inferred from email.

## Initial acceptance record

- PASS — local typecheck, production build, and the full default unit suite (2,754 passed, 68 skipped). The opt-in PostgreSQL identity suite also passes six scenarios on its dedicated database.
- PASS — actual Chrome, 320/360/390/1440 px, light/dark recovery and login screens; password reset/replay/prior-session rejection; signup, change-email and linked-phone workflow with synthetic delivery. Three browser scenarios pass.
- PASS — separate synthetic PostgreSQL backup/restore and migration idempotency; verified that the legitimate owner has an explicit administrative role prior to rollout.
- PASS — one separately approved SMTP transport test from the production host was accepted by Gmail and the owner confirmed inbox receipt. This was an isolated transport test and did not touch the live application database or activate the service.
- NOT_RUN — production migration, worker activation, SMS provider/device delivery, and end-to-end live account acceptance. Keep the owner approval gate in force.

## Email pilot verification and independent activation

The [official #420 release](https://github.com/alirezasafaei-dev/persiantoolbox/actions/runs/51869722883) passed on 26 December with a fresh backup and additive migration. A separate QA identity received the signup, password recovery and security messages in its inbox. The owner account was not used for the test. The browser completed email confirmation and login, lost its prior session on reset, saw the server reject the consumed link, and signed in with the new password. No second signup gift or payment was created. Reopening another fragment in the same tab exposed stale UI state. Regression coverage now includes an in-flight response from the previous link.

For owner-approved account mail, use the email-specific delivery mode in the web runtime and isolated worker. Keep the shared mode on the pilot setting and phone OTP disabled. Check for pending pre-approval events before enabling delivery. Install and verify the worker built from the same tested tree, retain its predecessor and both protected settings backups, then use the canonical blue-green workflow. No additional database migration is required. Check the effective flags independently on the active release and worker, the restricted test-mail destination, queue status, service result, and public readiness. Never send test messages to customer addresses. For a hold, restore the restricted email mode in both components and retain the additive tables and account data.

This approval is limited to account transactions. SMS remains gated by the dedicated provider pilot and owner verification. The results above do not establish production SMS delivery or a real change to an existing customer's email address.
