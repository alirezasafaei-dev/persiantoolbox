import { expect, type Locator } from '@playwright/test';

// The first operation can include downloading and starting the PDF engine.
export const pdfWorkerResult = { timeout: 30_000 };
export async function selectPdfWhenReady(
  input: Locator,
  files: Parameters<Locator['setInputFiles']>[0],
) {
  await expect(input).toBeEnabled(pdfWorkerResult);
  await input.setInputFiles(files);
}
