import { getSalaryLaws } from './salary.laws';

// Ordinary 1405 work, 30-day wage input. No determination of eligibility,
// special leave, workplace agreements or amounts already settled.
export const payrollBasis = 'ordinary-1405-v1';
export const yearDays = 365;

// Single article on annual awards (1370/12/06) and note 1.
export function annualAward(monthlyWage: number, days = yearDays) {
  const ceiling = 90 * getSalaryLaws().dailyMinimumWage;
  const fullYear = Math.min(monthlyWage * 2, ceiling);
  return {
    basis: payrollBasis,
    ceiling,
    fullYear,
    annualBonus: Math.round((fullYear * days) / yearDays),
  };
}

// Labour Act art. 24 and art. 7 note 4 for fixed-term contracts.
export function servicePay(wage: number, years: number, months = 0) {
  return Math.round(wage * (years + months / 12));
}
export function unusedLeavePay(wage: number, days: number) {
  return Math.round((wage * days) / 30);
}

// Art. 64, ordinary six-day week. Keep fractions until final display.
export function ordinaryLeave(wage: number, days: number, usedLeave: number) {
  const entitlement = (26 * days) / yearDays;
  const remaining = Math.max(0, entitlement - usedLeave);
  const display = (value: number) => Number(value.toFixed(2));
  return {
    basis: payrollBasis,
    annualLeave: display(entitlement),
    usedLeave,
    remainingLeave: display(remaining),
    excess: display(Math.max(0, usedLeave - entitlement)),
    leaveValue: unusedLeavePay(wage, remaining),
  };
}
