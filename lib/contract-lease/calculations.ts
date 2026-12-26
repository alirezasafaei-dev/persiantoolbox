export { formatDate, getCurrentDate, toPersianDigits } from '@/lib/contract-tools/civil-date';

export function createLeaseId(): string {
  return `lse_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
