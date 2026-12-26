export function normalizeIranianPhone(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  let normalized = value
    .replace(/[۰-۹٠-٩]/g, (digit) =>
      String(
        '۰۱۲۳۴۵۶۷۸۹'.includes(digit) ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) : '٠١٢٣٤٥٦٧٨٩'.indexOf(digit),
      ),
    )
    .replace(/[\s()-]/g, '');
  if (/^09\d{9}$/.test(normalized)) {
    normalized = `+98${normalized.slice(1)}`;
  }
  if (/^9\d{9}$/.test(normalized)) {
    normalized = `+98${normalized}`;
  }
  if (/^00989\d{9}$/.test(normalized)) {
    normalized = `+${normalized.slice(2)}`;
  }
  return /^\+989\d{9}$/.test(normalized) ? normalized : null;
}

export function normalizeOtp(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const code = value
    .replace(/[۰-۹٠-٩]/g, (digit) =>
      String(
        '۰۱۲۳۴۵۶۷۸۹'.includes(digit) ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) : '٠١٢٣٤٥٦٧٨٩'.indexOf(digit),
      ),
    )
    .trim();
  return /^\d{6}$/.test(code) ? code : null;
}
