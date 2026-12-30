import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SmartCTA } from '@/components/ui/SmartCTA';
import PrivacyPolicyPage from '@/components/features/monetization/PrivacyPolicyPage';
import PopularToolsSection from '@/components/home/PopularToolsSection';
import TestimonialsSection from '@/components/home/TestimonialsSection';
import { testimonials } from '@/lib/testimonials';
import { getHomeHowItWorksSteps, getHomeTrustCards, HOME_PRIVACY_ANSWER } from '@/lib/home-copy';
import { getToolByPathOrThrow, getCategoryContent } from '@/lib/tools-registry';

vi.mock('next/navigation', () => ({ usePathname: () => '/about' }));
afterEach(() => localStorage.clear());

it('documents browser opt-in for persistent chat and draft storage', () => {
  const { container } = render(<PrivacyPolicyPage />);
  expect(container).not.toHaveTextContent('تا پایان همان نشست باقی می‌ماند');
  expect(container).toHaveTextContent(/ذخیره تاریخچه در این مرورگر.*پیش‌نویس/);
  expect(container).toHaveTextContent(/Cloudflare Workers AI/);
  expect(container).toHaveTextContent(/FlatAI/);
});

it.each([
  [8, '/account', /خرید|پرداخت/],
  [15, '/pricing', /اعتبار|خروجی/],
] as const)(
  'does not advertise unsupported account benefits at %i visits',
  async (count, href, text) => {
    localStorage.setItem('persiantoolbox.usage.count', String(count));
    const { container } = render(<SmartCTA />);
    const link = await screen.findByRole('link');
    expect(link).toHaveAttribute('href', href);
    expect(container).not.toHaveTextContent(/نتایج محاسبات خود را ذخیره|بدون محدودیت/);
    expect(container).toHaveTextContent(text);
    expect(link.querySelector('button')).toBeNull();
  },
);

it('does not publish unverified endorsements or an empty testimonials heading', () => {
  expect(testimonials).toHaveLength(0);
  const { container } = render(<TestimonialsSection />);
  expect(container).toBeEmptyDOMElement();
});

it('makes the currency rate source clear and does not guarantee lossless compression', () => {
  render(<PopularToolsSection />);
  const currency = screen.getByRole('link', { name: /مبدل ارز/ });
  expect(currency).toHaveTextContent(/دستی/);
  expect(currency).toHaveTextContent(/مرجع/);
  expect(currency).not.toHaveTextContent(/لحظه‌ای/);
  const pdf = screen.getByRole('link', { name: /فشرده‌سازی PDF/ });
  expect(pdf).not.toHaveTextContent(/بدون افت|بدون کاهش کیفیت|تضمین/);
  expect(pdf).toHaveTextContent(/کیفیت/);
});

it('distinguishes local editing from optional online AI processing before the user enters anything', () => {
  const steps = getHomeHowItWorksSteps()
    .map((step) => step.desc)
    .join(' ');
  expect(steps).not.toMatch(/همه چیز در همین صفحه می‌ماند|پردازش همان لحظه در مرورگر تمام می‌شود/);
  expect(steps).toMatch(/آنلاین|اینترنت/);
  const scope = getHomeTrustCards()
    .map((item) => item.desc)
    .join(' ');
  expect(scope).toContain('ویرایش');
  expect(scope).toContain('آنلاین');
  expect(HOME_PRIVACY_ANSWER).toContain('مرورگر');
  expect(HOME_PRIVACY_ANSWER).toContain('چت');
  expect(HOME_PRIVACY_ANSWER).toContain('تصویرساز');
  expect(HOME_PRIVACY_ANSWER).toContain('رضایت');
  const landing = getToolByPathOrThrow('/image-tools');
  expect(landing.description).not.toContain('کاملاً آفلاین');
  expect(landing.description).toMatch(/آنلاین|اینترنت/);
  const guide = getCategoryContent('image-tools')?.paragraphs.join(' ');
  expect(guide).not.toContain('تمام پردازش‌ها در مرورگر');
  expect(guide).toMatch(/تصویرساز.*رضایت/);
});

it('explains optional local financial storage and account checks in the category guide', () => {
  const answers = getCategoryContent('finance-tools')
    ?.faq.map((item) => item.answer)
    .join(' ');
  expect(answers).toContain('ذخیره');
  expect(answers).toContain('مرورگر');
  expect(answers).toContain('حساب');
});
