import { expect, type Page } from '@playwright/test';

/** Exercise the real in-page summary. Even a readable session hint cannot authorize a write. */
export async function watchDownloadSummary(page: Page) {
  const writes: string[] = [];
  await page.route('**/api/history*', (route) => {
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD') writes.push(method);
    return route.fulfill({ status: 410, json: { ok: false } });
  });
  const initial = await page.evaluate(() => [
    localStorage.getItem('persian-tools.history.v1'),
    sessionStorage.getItem('persian-tools.history.v1'),
  ]);
  const summary = page.getByRole('status', { name: 'آخرین اقدام همین صفحه' });
  return async (expected: RegExp) => {
    expect(writes).toEqual([]);
    await expect(summary).toBeVisible();
    await expect(summary).toContainText(expected);
    expect(writes).toEqual([]);
    expect(
      await page.evaluate(() => [
        localStorage.getItem('persian-tools.history.v1'),
        sessionStorage.getItem('persian-tools.history.v1'),
      ]),
    ).toEqual(initial);
    return summary.evaluate((el) => ({
      tool: el.getAttribute('name'),
      inputSummary: el.querySelector('span')?.textContent,
      outputSummary: el.querySelector('strong')?.textContent,
    }));
  };
}
