import { query } from '@/lib/server/db';

const DAY_MS = 86_400_000;
const TIME_ZONE = 'Asia/Tehran';
const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function localDay(instant: number): string {
  const parts = Object.fromEntries(
    calendar.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return `${parts['year']}-${parts['month']}-${parts['day']}`;
}

function dayStart(day: string): number {
  const center = Date.parse(`${day}T00:00:00Z`);
  let low = center - DAY_MS;
  let high = center + DAY_MS;
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2);
    if (localDay(middle) < day) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return high;
}

const LEDGER_QUERY = `
WITH in_window AS (
  SELECT p.id, p.user_id, p.status, p.completed_at, p.gateway_amount_irr,
         p.metadata->>'planId' AS plan_id,
         NULLIF(btrim(p.gateway_ref_id), '') IS NOT NULL AS has_provider_ref
  FROM payments p
  WHERE p.gateway_name = 'zarinpal'
    AND p.completed_at >= $1::bigint AND p.completed_at < $2::bigint
    AND p.status IN ('completed', 'reconciliation_required')
), classified AS (
  SELECT p.*,
    (p.status = 'completed' AND p.has_provider_ref) AS is_reportable,
    EXISTS (
      SELECT 1 FROM payment_fulfillments f
      JOIN subscriptions s ON s.id = f.subscription_id AND s.user_id = p.user_id
      WHERE f.payment_id = p.id AND f.fulfillment_type = 'subscription'
        AND s.plan_id = p.plan_id
        AND f.fulfilled_at >= p.completed_at AND f.fulfilled_at <= $3::bigint
    ) AS has_matching_delivery
  FROM in_window p
), totals AS (
  SELECT
    COUNT(*) FILTER (WHERE is_reportable) AS recorded_completed_with_ref,
    COUNT(*) FILTER (WHERE is_reportable AND gateway_amount_irr IS NULL) AS completed_missing_irr,
    COUNT(*) FILTER (WHERE is_reportable AND has_matching_delivery AND plan_id <> 'pack-3')
      AS recorded_subscription_fulfilled,
    COUNT(*) FILTER (WHERE is_reportable AND has_matching_delivery AND plan_id = 'pack-3')
      AS recorded_export_pack_fulfilled,
    COUNT(*) FILTER (WHERE status = 'completed' AND NOT has_provider_ref) AS completed_missing_ref,
    COUNT(*) FILTER (WHERE status = 'reconciliation_required') AS in_window_reconciliation,
    COALESCE(SUM(gateway_amount_irr) FILTER (WHERE is_reportable), 0) AS known_completed_subtotal_irr
  FROM classified
), coverage AS (
  SELECT
    COUNT(*) FILTER (WHERE p.gateway_name = 'zarinpal' AND p.status = 'completed'
      AND p.completed_at IS NULL) AS created_completed_missing_time,
    COUNT(*) FILTER (WHERE p.gateway_name = 'zarinpal' AND p.status = 'reconciliation_required'
      AND p.completed_at IS NULL) AS created_reconciliation_missing_time,
    COUNT(*) FILTER (WHERE p.gateway_name IS NULL AND p.status = 'completed')
        AS created_completed_provider_unknown
  FROM payments p
  WHERE p.created_at >= $1::bigint AND p.created_at < $2::bigint
)
SELECT recorded_completed_with_ref::text,
       completed_missing_irr::text,
       recorded_subscription_fulfilled::text,
       recorded_export_pack_fulfilled::text,
       completed_missing_ref::text,
       in_window_reconciliation::text,
       known_completed_subtotal_irr::text,
       CASE WHEN completed_missing_irr = 0 THEN known_completed_subtotal_irr::text ELSE NULL END
         AS completed_with_ref_gross_irr,
       created_completed_missing_time::text,
       created_reconciliation_missing_time::text,
       created_completed_provider_unknown::text
FROM totals CROSS JOIN coverage
`;

const DECIMAL_FIELDS = [
  'recorded_completed_with_ref',
  'completed_missing_irr',
  'recorded_subscription_fulfilled',
  'recorded_export_pack_fulfilled',
  'completed_missing_ref',
  'in_window_reconciliation',
  'known_completed_subtotal_irr',
  'created_completed_missing_time',
  'created_reconciliation_missing_time',
  'created_completed_provider_unknown',
] as const;

function readTotals(rows: Array<Record<string, unknown>>) {
  const row = rows[0];
  if (rows.length !== 1 || !row) {
    throw new Error('Missing finance totals');
  }
  function decimal(key: (typeof DECIMAL_FIELDS)[number]): string {
    const value = row?.[key];
    if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]{0,39})$/.test(value)) {
      throw new Error('Invalid finance total');
    }
    return value;
  }
  const result = Object.fromEntries(DECIMAL_FIELDS.map((key) => [key, decimal(key)])) as Record<
    (typeof DECIMAL_FIELDS)[number],
    string
  >;
  const count = BigInt(decimal('recorded_completed_with_ref'));
  const missing = BigInt(decimal('completed_missing_irr'));
  const delivered =
    BigInt(decimal('recorded_subscription_fulfilled')) +
    BigInt(decimal('recorded_export_pack_fulfilled'));
  const subtotal = decimal('known_completed_subtotal_irr');
  const gross = missing === 0n ? subtotal : null;
  if (
    row['completed_with_ref_gross_irr'] !== gross ||
    missing > count ||
    delivered > count ||
    (subtotal === '0') !== (count === missing)
  ) {
    throw new Error('Inconsistent finance totals');
  }
  return { ...result, completed_with_ref_gross_irr: gross };
}

export async function readAdminFinanceReport(asOf: number) {
  const endExclusive = localDay(asOf);
  const startInclusive = new Date(Date.parse(`${endExclusive}T00:00:00Z`) - 28 * DAY_MS)
    .toISOString()
    .slice(0, 10);
  const startMs = dayStart(startInclusive);
  const endMs = dayStart(endExclusive);
  const { rows } = await query<Record<string, unknown>>(LEDGER_QUERY, [startMs, endMs, asOf]);
  return {
    source: 'payments-and-payment-fulfillments',
    scope: 'app-recorded-zarinpal-labelled-completions-with-reference',
    currency: 'IRR',
    basis: 'completed_at',
    coverageBasis: 'created_at',
    asOf: new Date(asOf).toISOString(),
    window: { timezone: TIME_ZONE, startInclusive, endExclusive, startMs, endMs },
    result: readTotals(rows),
    settlement: { status: 'not-verified', amountIrr: null },
    attribution: { status: 'not-available' },
  };
}
