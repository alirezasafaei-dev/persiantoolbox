import { toEnglishDigits } from '@/shared/utils/numbers';

// Keep sums and annual projections within safe integer precision.
export function payrollAmount(text: string, optional = false): number | null {
  const raw = toEnglishDigits(text.trim());
  if (!raw && optional) {
    return 0;
  }
  if (!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(raw)) {
    return null;
  }
  const value = Number(raw.replaceAll(',', ''));
  return value <= Number.MAX_SAFE_INTEGER / 100 && (optional || value > 0) ? value : null;
}
