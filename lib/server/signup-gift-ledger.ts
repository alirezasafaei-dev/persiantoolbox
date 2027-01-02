// Fixed SQL fragment for gift ledger lookups. Both callers alias the gift row
// as s and export transactions as t. Legacy untagged exports count only when
// they predate any paid coverage, never merely because the gift hasn't expired.
export const signupGiftLedgerPredicate = `
  t.user_id = s.user_id::text AND t.status IN ('reserved', 'confirmed')
  AND t.created_at >= s.started_at AND t.created_at < s.expires_at
  AND (t.export_type IN ('clean-trial', 'clean-gift-mixed') OR
    (t.export_type = 'clean' AND NOT EXISTS (
      SELECT 1 FROM subscriptions p WHERE p.user_id = s.user_id
        AND p.plan_id <> 'trial' AND p.started_at <= t.created_at
    )))`;
