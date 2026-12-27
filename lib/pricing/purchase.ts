import { CREDIT_PLANS, type CreditPlan, type CreditPlanId } from './exportCredits';
import type { PublicPricingConfig } from './pricingConfig';

export const ANNUAL_PERIOD_DAYS = 365;
export const ANNUAL_PLAN_IDS = ['basic', 'standard', 'pro'] as const;
export type BillingPeriod = 'monthly' | 'yearly';

export function isAnnualPlan(id: unknown): id is (typeof ANNUAL_PLAN_IDS)[number] {
  return ANNUAL_PLAN_IDS.some((plan) => plan === id);
}

export function purchasePlans(pricing: PublicPricingConfig, period: BillingPeriod): CreditPlan[] {
  return pricing.plans.flatMap((plan) => {
    if (plan.id === 'free' || (period === 'yearly' && !isAnnualPlan(plan.id))) {
      return [];
    }
    const price = period === 'yearly' ? pricing.yearlyPrices[plan.id] : plan.price;
    if (price === undefined || !Number.isSafeInteger(price) || price <= 0) {
      return [];
    }
    return [
      { ...plan, price, periodDays: period === 'yearly' ? ANNUAL_PERIOD_DAYS : plan.periodDays },
    ];
  });
}

export function planTitle(pricing: PublicPricingConfig | null, id: string): string {
  if (id === 'trial') {
    return 'هدیه ثبت‌نام';
  }
  // A retired plan can still have an active entitlement.
  return (
    pricing?.plans.find((plan) => plan.id === id)?.title ??
    CREDIT_PLANS.find((plan) => plan.id === id)?.title ??
    'اشتراک'
  );
}

export type PurchaseContext = {
  fromPricing?: boolean;
  yearlyPricing?: boolean;
  selectedPlanId?: CreditPlanId;
  destination?: '/subscription' | '/premium';
  reviewRequired?: boolean;
};

export function readPurchaseContext(params: URLSearchParams): PurchaseContext {
  const unique = (key: string) => (params.getAll(key).length === 1 ? params.get(key) : null);
  if (params.getAll('from').includes('pricing')) {
    const yearlyPricing = unique('billing') === 'yearly';
    const plan = CREDIT_PLANS.find((p) => p.id !== 'free' && p.id === unique('planId'));
    if (
      unique('from') !== 'pricing' ||
      params.has('review') ||
      (params.has('billing') && !yearlyPricing && unique('billing') !== 'monthly') ||
      (params.has('planId') && (!plan || (yearlyPricing && !isAnnualPlan(plan.id))))
    ) {
      return { fromPricing: true, yearlyPricing, reviewRequired: true };
    }
    return {
      fromPricing: true,
      yearlyPricing,
      ...(plan && (!yearlyPricing || isAnnualPlan(plan.id)) ? { selectedPlanId: plan.id } : {}),
    };
  }
  const destination = unique('redirect');
  return destination === '/subscription' || destination === '/premium' ? { destination } : {};
}

export function purchasePath(
  path: '/account' | '/forgot-password' | '/pricing',
  context: PurchaseContext,
): string {
  const query = new URLSearchParams();
  if (context.fromPricing) {
    if (path !== '/pricing') {
      query.set('from', 'pricing');
    }
    if (context.reviewRequired && !context.selectedPlanId && path !== '/pricing') {
      query.set('review', '1');
    }
    if (context.yearlyPricing === true || context.selectedPlanId !== undefined) {
      query.set('billing', context.yearlyPricing ? 'yearly' : 'monthly');
    }
    if (context.selectedPlanId) {
      query.set('planId', context.selectedPlanId);
    }
  } else if (context.destination && path !== '/pricing') {
    query.set('redirect', context.destination);
  }
  return query.size ? `${path}?${query.toString()}` : path;
}

export function quote(
  plan: Pick<CreditPlan, 'id' | 'price' | 'periodDays'>,
  billingPeriod: BillingPeriod,
) {
  return { planId: plan.id, billingPeriod, amountToman: plan.price, periodDays: plan.periodDays };
}
