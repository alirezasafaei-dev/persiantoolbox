# ZarinPal subscription checkout recovery

## Provider evidence

For #345 and #347, the merchant supplied a written reply from ZarinPal technical support. The reply states that a production Authority has a 30-minute payment window, then moves to `FAILED` if payment was abandoned. ZarinPal currently documents no endpoint for canceling an Authority manually. Support advised issuing a fresh session after the old Authority reaches `FAILED` and using Verify to establish payment. Sandbox cannot perform a real payment. The public [Inquiry contract](https://www.zarinpal.com/docs/paymentGateway/otherMethods/Inquiry) describes the status codes. The [connection guide](https://www.zarinpal.com/docs/paymentGateway/connectToGateway) documents Verify codes 100 and 101.

The server saves the time it receives the Authority, which is an upper bound on issuance. It opens checkout only when an authenticated Inquiry sent at or after the 30-minute boundary returns `FAILED` for the same Authority and the stored order still matches. The account countdown is approximate. An older matching order can establish a conservative timestamp with its first conclusive production Inquiry, then recheck after 30 minutes. Orders with conflicting or insufficient data go to support.

## Support and reconciliation

Find the order through the account holder's internal payment ID. In restricted tooling, compare the payment owner, plan, amount in Toman and IRR, Authority, provider environment, reference and fulfillment ledger. Keep those identifiers out of public issue comments.

- For an open or uncertain session, keep the purchase gate in place. Check the same Authority in the merchant panel. If the account recorded a conservative timestamp on its first check, ask the customer to check again after 30 minutes. Escalate persistent `IN_BANK` or conflicting records to ZarinPal.
- For a reservation with no Authority after an interrupted checkout, check the attempt and provider records for that order. Confirm that no payable link was exposed before any authorized correction.
- For verified-but-undelivered historical orders, prove the provider Verify result for the stored order and confirm that neither the immutable ledger nor a legacy subscription link records delivery. Review `pnpm payments:reconcile` output before any separately authorized targeted repair. Keep existing fulfillment records intact.
- Treat `ZARINPAL_REVERSED` as a reversal case. Confirm it in the merchant panel and review the financial and entitlement records under the refund procedure. The recovery flow never calls [Reverse](https://www.zarinpal.com/docs/paymentGateway/moreFeatures/reverse) or automatically grants access or reopens checkout on that result.
- If the merchant panel establishes final nonpayment but the application lacks sufficient evidence, record the provider evidence and obtain approval for the specific state correction. A browser cancellation, local row age, or an unsuccessful Verify alone is insufficient.

## Rollback

This change uses the existing payment schema. If checkout or fulfillment regresses after release, disable new purchases through the existing subscription feature switch and preserve all payment and delivery rows. Keep fulfillment recovery available through authorized operations while the switch is off. Revert to the previously verified application release using the established deployment rollback procedure. Keep new purchases disabled until the restored checkout is proven to respect unresolved sessions, since older releases may open a second payment. Verify the public release SHA, health, and payment status views before reopening purchases.

## Production acceptance after approval

1. Use dedicated owner-controlled test accounts and the smallest approved plan. Record coarse event times and results. Keep full payment identifiers in restricted records.
2. Start a session, cancel it at the gateway, and open the account payment history. Confirm the same StartPay destination remains available while eligible. Confirm that clicking purchase again does not issue another Authority.
3. In a separate account, close the gateway tab without returning. At or after 30 minutes, check the exact old Authority. If it is `IN_BANK` or unknown, confirm checkout remains blocked and support can diagnose the attempt. When it returns `FAILED`, verify two simultaneous buy requests yield one new session.
4. With separate approval for a real charge, complete one purchase and verify the receipt and subscription. Replay the return and refresh account status. Confirm a single delivery record and no second extension. Use the existing approved refund process if the transaction requires reimbursement.
5. Exercise the normal post-deploy health checks. If acceptance fails, pause purchases and follow the rollback steps above.
