import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ToolSearch from '@/components/home/ToolSearch';
import SearchContent from '@/app/search/SearchContent';
import CategoryGrid from '@/components/home/CategoryGrid';
import ToolsDashboardPage from '@/components/features/tools-dashboard/ToolsDashboardPage';
import {
  getCategories,
  getCategoryDisplayEntries,
  getToolCountForDisplay,
  toolsRegistry,
} from '@/lib/tools-registry';
import { getCategoryLandingPath } from '@/lib/category-catalog';
import { searchTools } from '@/lib/tool-search';

const { track, push } = vi.hoisted(() => ({ track: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(location.search),
  useRouter: () => ({ push }),
}));
vi.mock('@/shared/analytics/events', () => ({
  trackAnalyticsEvent: track,
  ANALYTICS_EVENTS: { SEARCH_USE: 'search' },
}));

afterEach(() => {
  history.replaceState(null, '', '/');
  vi.clearAllMocks();
});

const toPdf = '/pdf-tools/convert/image-to-pdf';
const toImage = '/pdf-tools/convert/pdf-to-image';
it.each([
  ...[
    'عکس به PDF',
    'تبدیل عکس به پی دی اف',
    'تصویر به پی‌دی‌اف',
    'PNG به PDF',
    'تبدیل تصویر به pdf',
    'image to pdf',
    'عکس‌به‌پی‌دی‌اف',
  ].map((q) => [q, toPdf] as const),
  ...['PDF به عکس', 'پی‌دی‌اف به عکس', 'پی دی اف به تصویر', 'pdf to image', 'PDF به PNG'].map(
    (q) => [q, toImage] as const,
  ),
  ...['کدملی', 'كد ملي', 'کد‌ملی', 'کُد مِلّی', 'اعتبارسنجی کدملی'].map(
    (q) => [q, '/validation-tools/national-id'] as const,
  ),
  ...['وام', 'محاسبه وام', 'قسط وام', 'وام مسکن', 'loan'].map((q) => [q, '/loan'] as const),
  ['محاسبه حقوق', '/salary'],
  ['سود بانکی', '/interest'],
  ['رزومه ساز', '/career-tools/resume-builder'],
  ['افزودن متن به عکس', '/image-tools/text-on-image'],
  ['تولید رمز', '/validation-tools/persian-password'],
  ['شماره شبا', '/validation-tools/sheba'],
  ['QR code', '/validation-tools/image-to-qr'],
  ['ابزار QR', '/validation-tools/image-to-qr'],
  ['نیم فاصله', '/writing-tools/persian-writing-studio'],
  ['مبایعه‌نامه', '/contract-tools/sale-agreement'],
  ['تبدیل رقم', '/text-tools/number-converter'],
  ['وب پی', '/image-tools/image-format-converter'],
  ['PNG به JPG', '/image-tools/image-format-converter'],
  ['نقشه سایت', '/seo-tools/sitemap-checker'],
] as const)('respects direction and canonical intent in %s', (q, path) => {
  for (const entries of [
    toolsRegistry,
    [...toolsRegistry].reverse(),
    toolsRegistry.filter((t) => t.kind === 'tool'),
  ]) {
    expect(searchTools(entries, q, 1).map((t) => t.path)).toEqual([path]);
  }
});

it('identifies the full catalog without advertising a financial calculator or guaranteed offline access', () => {
  const hub = toolsRegistry.find((t) => t.path === '/tools');
  expect(hub).toMatchObject({ kind: 'hub', title: 'همه ابزارها', tier: 'Hybrid' });
  expect(searchTools(undefined, 'همه ابزارها', 1).map((t) => t.path)).toEqual(['/tools']);
  for (const query of ['محاسبه وام', 'محاسبه حقوق', 'سود بانکی']) {
    expect(searchTools(undefined, query, 200).map((t) => t.path)).not.toContain('/tools');
  }
});

it('does not turn punctuation, format marks or a removed alias into results', () => {
  for (const q of ['‌', '   َ  ', '!؟', 'پدافزارناشناخته۱۲۳'])
    expect(searchTools(undefined, q)).toEqual([]);
  expect(searchTools(undefined, 'رزومه', 200).every((t) => t.indexable)).toBe(true);
  expect(
    searchTools(undefined, 'رزومه', 200).some((t) => t.path === '/text-tools/resume-builder'),
  ).toBe(false);
  expect(searchTools([], 'عکس به PDF')).toEqual([]);
  expect(searchTools(undefined, 'PNG', 200).map((t) => t.path)).not.toContain(
    '/image-tools/rotate-image',
  );
  expect(searchTools(undefined, 'عکس به PDF', 200).map((t) => t.path)).not.toContain(toImage);
});

it('counts and links each canonical indexable tool exactly once across all eleven groups', () => {
  const categories = getCategories();
  expect(categories).toHaveLength(11);
  const items = categories.flatMap((c) => getCategoryDisplayEntries(c.id));
  const canonical = toolsRegistry.filter((t) => t.indexable && t.kind === 'tool');
  expect(items).toHaveLength(getToolCountForDisplay());
  expect(new Set(items.map((t) => t.path))).toEqual(new Set(canonical.map((t) => t.path)));
  expect(getCategoryLandingPath('finance-tools')).toBe('/tools?category=finance-tools');
  render(<CategoryGrid />);
  const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
  for (const c of categories) {
    expect(links).toContain(`/topics/${c.id}`);
    expect(links).toContain(getCategoryLandingPath(c.id));
  }
  expect(links).not.toContain('/text-tools/resume-builder');
});

it('provides a navigable empty state without sending raw text for typed or selected results', () => {
  const marker = 'آزمایش‌ناشناخته۵۴۳۲۱';
  render(<ToolSearch />);
  const box = screen.getByRole('combobox');
  fireEvent.change(box, { target: { value: marker } });
  expect(screen.getByRole('link', { name: /دسته‌بندی/ })).toHaveAttribute('href', '/topics');
  expect(JSON.stringify(track.mock.calls)).not.toContain(marker);
  fireEvent.keyDown(box, { key: 'Escape' });
  expect(box).toHaveAttribute('aria-expanded', 'false');
  fireEvent.change(box, { target: { value: 'عکس به PDF' } });
  const options = within(screen.getByRole('listbox')).getAllByRole('option');
  expect(options[0]).toHaveAttribute('href', toPdf);
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(push).toHaveBeenCalledWith(toPdf);
  expect(JSON.stringify(track.mock.calls)).not.toContain('عکس به PDF');
});

it('links the empty full-page search to categories and ranks the inverse directions', () => {
  render(<SearchContent />);
  const box = screen.getByLabelText('جستجوی ابزارها');
  fireEvent.change(box, { target: { value: 'پدافزارناشناخته۱۲۳' } });
  expect(screen.getByRole('link', { name: /دسته‌بندی/ })).toHaveAttribute('href', '/topics');
  fireEvent.change(box, { target: { value: 'عکس به PDF' } });
  expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', toPdf);
  fireEvent.change(box, { target: { value: 'پی دی اف به تصویر' } });
  expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', toImage);
});

it('syncs the category with native history while preserving unrelated state and keeping search local', () => {
  history.replaceState(null, '', '/tools?category=finance-tools&from=local#list');
  const view = render(<ToolsDashboardPage />);
  const all = () => screen.getByRole('button', { name: /همه ابزارها/ });
  fireEvent.click(all());
  expect(location.pathname + location.search + location.hash).toBe('/tools?from=local#list');
  view.rerender(<ToolsDashboardPage />);
  expect(all()).toHaveAttribute('aria-pressed', 'true');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'عکس به PDF' } });
  expect(
    screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/pdf-tools/'))[0],
  ).toHaveAttribute('href', toPdf);
  expect(location.search).toBe('?from=local');
  fireEvent.click(screen.getByRole('button', { name: /ابزارهای تصویر/ }));
  expect(new URL(location.href).searchParams.get('category')).toBe('image-tools');
  history.replaceState(null, '', '/tools?category=unknown');
  view.rerender(<ToolsDashboardPage />);
  expect(all()).toHaveAttribute('aria-pressed', 'true');
});

it('reads the current URL on each history traversal even before the router rerenders', () => {
  const base = '/tools?from=sample';
  history.replaceState(null, '', `${base}&category=image-tools#list`);
  render(<ToolsDashboardPage />);
  const selected = (name: RegExp) => screen.getByRole('button', { name, pressed: true });
  const entries = () =>
    within(screen.getByRole('region', { name: 'فهرست ابزارها' })).getAllByRole('link');
  expect(selected(/تصویر/)).toBeVisible();
  for (const [query, title, total] of [
    ['', /همه ابزارها/, getToolCountForDisplay()],
    ['&category=finance-tools', /مالی/, getCategoryDisplayEntries('finance-tools').length],
    ['', /همه ابزارها/, getToolCountForDisplay()],
  ] as const) {
    history.replaceState(null, '', `${base}${query}#list`);
    fireEvent(window, new PopStateEvent('popstate'));
    expect(selected(title)).toBeVisible();
    expect(entries()).toHaveLength(total);
    expect(location.search + location.hash).toBe(`?from=sample${query}#list`);
  }
  history.replaceState(null, '', `${base}&category=image-tools#list`);
  fireEvent(window, new Event('pageshow'));
  expect(selected(/تصویر/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /مالی/ }));
  expect(selected(/مالی/)).toBeVisible();
  expect(location.search + location.hash).toBe('?from=sample&category=finance-tools#list');
  const current = history.length;
  fireEvent.click(selected(/مالی/));
  expect(history.length).toBe(current);
});

it.each([
  ['search', SearchContent, '#search-input', 'p[role=status] + div a'],
  ['tools', ToolsDashboardPage, '#tools-search', '[aria-label="فهرست ابزارها"] a'],
] as const)(
  'uses a query typed into the %s HTML before hydration',
  async (_name, Page, selector, results) => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<Page />);
    document.body.append(container);
    const input = container.querySelector<HTMLInputElement>(selector);
    if (!input) throw new Error('Missing server-rendered search control');
    const entry = 'کد ملی';
    input.value = entry;
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      expect(input).toHaveAttribute('autocomplete', 'off');
      await act(async () => {
        root = hydrateRoot(container, <Page />, {
          onRecoverableError: (error) => errors.push(error),
        });
      });
      expect(errors).toEqual([]);
      expect(container.querySelector(selector)).toBe(input);
      expect(input).toHaveValue(entry);
      expect(container.querySelector(results)).toHaveAttribute(
        'href',
        '/validation-tools/national-id',
      );
      fireEvent.change(input, { target: { value: 'عکس به PDF' } });
      expect(container.querySelector(results)).toHaveAttribute('href', toPdf);
      fireEvent.change(input, { target: { value: '' } });
      expect(input).toHaveValue('');
      expect(location.search).toBe('');
      expect(track).not.toHaveBeenCalled();
    } finally {
      await act(async () => root?.unmount());
      container.remove();
    }
  },
);

it('finds the embedded image compressor without counting another canonical page', () => {
  history.replaceState(null, '', '/tools');
  render(<ToolsDashboardPage />);
  const link = () => screen.queryByRole('link', { name: /فشرده‌سازی تصویر/ });
  expect(link()).toHaveAttribute('href', '/image-tools#compress');
  fireEvent.click(screen.getByRole('button', { name: /ابزارهای تصویر/ }));
  expect(link()).toHaveAttribute('href', '/image-tools#compress');
  expect(screen.getByLabelText('فهرست ابزارها').querySelectorAll('a')).toHaveLength(
    getCategoryDisplayEntries('image-tools').length,
  );
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'کاهش حجم عکس' } });
  expect(link()).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /مالی/ }));
  expect(link()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /همه ابزارها/ }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'کد ملی' } });
  expect(link()).toBeNull();
});
