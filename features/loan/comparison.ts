export function numeric(value: string) {
  return value.trim() ? Number(value) : NaN;
}
export function validYears(years: number) {
  return Number.isInteger(years) && years >= 1 && years <= 30;
}
export function validMoney(amount: number) {
  return Number.isSafeInteger(amount) && amount >= 0;
}
export function validRate(rate: number) {
  return Number.isFinite(rate) && rate >= 0;
}
export function repayment(principal: number, annualRate: number, years: number) {
  const months = years * 12;
  const rate = annualRate / 1200;
  const factor = -Math.expm1(-months * Math.log1p(rate));
  const payment = rate === 0 ? principal / months : principal * (rate / factor);
  function balance(month: number) {
    const left = Math.max(0, months - month);
    if (!left) {
      return 0;
    }
    return rate === 0
      ? (principal * left) / months
      : principal * (-Math.expm1(-left * Math.log1p(rate)) / factor);
  }
  return { payment, balance, cost: Math.round(payment * months - principal) };
}
