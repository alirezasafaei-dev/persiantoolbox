import { contractNumber } from '@/lib/contract-tools/field-values';

export { formatDate, getCurrentDate, toPersianDigits } from '@/lib/contract-tools/civil-date';

export function createEmploymentId(): string {
  return `emp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
export function calculateMonthlySalary(baseSalary: string, allowances: number[]): string {
  const base = contractNumber(baseSalary) ?? 0;
  return String(base + allowances.reduce((total, allowance) => total + allowance, 0));
}
