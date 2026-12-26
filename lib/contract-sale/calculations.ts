import { numberToWordsFa } from '@/shared/utils/numbers';
import { contractNumber } from '@/lib/contract-tools/field-values';
export { formatDate, getCurrentDate, toPersianDigits } from '@/lib/contract-tools/civil-date';

const scales = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون', 'کوادریلیون'] as const;

// Work in three-digit groups so accepted safe integers never lose their magnitude.
export function numberToWords(num: string): string {
  let amount = contractNumber(num);
  if (amount === null) {
    return '';
  }
  if (amount === 0) {
    return 'صفر';
  }
  const words: string[] = [];
  for (const scale of scales) {
    const group = amount % 1000;
    if (group > 0) {
      words.unshift([numberToWordsFa(group), scale].filter(Boolean).join(' '));
    }
    amount = Math.trunc(amount / 1000);
  }
  return words.join(' و ');
}

export function createContractId(): string {
  return `sale_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
