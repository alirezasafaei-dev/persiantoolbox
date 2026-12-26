import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
const state = vi.hoisted(() => ({
  request: vi.fn(),
  confirm: vi.fn(),
  cancel: vi.fn(),
  download: vi.fn(),
  downloadWord: vi.fn(),
}));
vi.mock('@/shared/hooks/useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => ({ isPremium: true, planId: 'pack-3' }),
}));
vi.mock('@/shared/hooks/useExportToken', () => ({
  useExportToken: () => ({
    requestToken: state.request,
    confirmExport: state.confirm,
    cancelReservation: state.cancel,
  }),
}));
vi.mock('@/lib/business-documents/export', () => ({
  downloadPdf: state.download,
  downloadDocx: state.downloadWord,
  isDocxAvailable: () => true,
}));
vi.mock('@/lib/business-documents/draft-storage', () => ({
  createDraftId: () => 'synthetic',
  canSaveDraft: () => true,
  saveDraft: vi.fn(),
  deleteDraft: vi.fn(),
  isDocument: () => true,
  readDrafts: () => [
    {
      id: 'synthetic',
      documentType: 'invoice',
      createdAt: '2026-03-20T15:00:00Z',
      updatedAt: '2026-03-21T15:00:00Z',
      seller: { name: 'Seller' },
      buyer: { name: 'Buyer' },
      items: [{ id: '1', description: 'Synthetic', quantity: 1, unitPrice: 10 }],
    },
  ],
}));
import DocumentStudio from '@/components/features/business-documents/DocumentStudio';
async function exportButton() {
  render(<DocumentStudio initialDocumentType="invoice" />);
  // Walk the rendered wizard using its final navigation button, not private callbacks.
  for (let i = 0; i < 6 && !screen.queryByRole('checkbox'); i++) {
    const buttons = screen.getAllByRole('button');
    const next = buttons.at(-1);
    if (!next) throw new Error('Missing navigation button');
    fireEvent.click(next);
  }
  fireEvent.click(screen.getByRole('checkbox'));
  return screen.getByRole('button', { name: /PDF/ });
}
beforeEach(() => {
  vi.clearAllMocks();
  state.request.mockResolvedValue({ reservationId: 'synthetic-reservation' });
  state.confirm.mockResolvedValue(undefined);
  state.cancel.mockResolvedValue(undefined);
});
it('cancels a reserved credit and never confirms after PDF generation fails', async () => {
  state.download.mockRejectedValueOnce(new Error('font failed'));
  fireEvent.click(await exportButton());
  await waitFor(() => expect(state.cancel).toHaveBeenCalledWith('synthetic-reservation'));
  expect(state.confirm).not.toHaveBeenCalled();
});
it('does not reserve twice while one PDF download is pending', async () => {
  let finish: () => void = () => {};
  state.download.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const button = await exportButton();
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(state.download).toHaveBeenCalled());
  expect(state.request).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(() => expect(state.confirm).toHaveBeenCalledWith('synthetic-reservation'));
});

it('blocks both paid formats while Word generation is pending, then permits a retry', async () => {
  let finish: () => void = () => {};
  state.downloadWord.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const pdf = await exportButton();
  const word = screen.getByRole('button', { name: /Word/ });
  fireEvent.click(word);
  fireEvent.click(word);
  fireEvent.click(pdf);
  await waitFor(() => expect(state.downloadWord).toHaveBeenCalled());
  expect(state.request).toHaveBeenCalledTimes(1);
  expect(state.download).not.toHaveBeenCalled();
  finish();
  await waitFor(() => expect(state.confirm).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(pdf).toBeEnabled());
  fireEvent.click(pdf);
  await waitFor(() => expect(state.confirm).toHaveBeenCalledTimes(2));
});

it('cancels the Word reservation after failure and unlocks both formats', async () => {
  state.downloadWord.mockRejectedValueOnce(new Error('Word generation failed'));
  const pdf = await exportButton();
  const word = screen.getByRole('button', { name: /Word/ });
  fireEvent.click(word);
  await waitFor(() => expect(state.cancel).toHaveBeenCalledWith('synthetic-reservation'));
  expect(state.confirm).not.toHaveBeenCalled();
  await waitFor(() => expect(pdf).toBeEnabled());
  expect(word).toBeEnabled();
});

it('does not cancel a delivered download or promise success on uncertain confirmation', async () => {
  state.confirm.mockRejectedValueOnce(new Error('offline'));
  const button = await exportButton();
  fireEvent.click(button);
  await screen.findByText(/دانلود آغاز شد، اما تأیید اعتبار کامل نشد/);
  expect(state.cancel).not.toHaveBeenCalled();
  expect(state.download).toHaveBeenCalledTimes(1);
});

it('does not promise a refund on an unconfirmed cancellation', async () => {
  state.downloadWord.mockRejectedValueOnce(new Error('generation failed'));
  state.cancel.mockResolvedValueOnce(false);
  await exportButton();
  fireEvent.click(screen.getByRole('button', { name: /Word/ }));
  await screen.findByText(/وضعیت اعتبار را در حساب بررسی کنید/);
  expect(screen.queryByText(/برگردانده شد|رزرو اعتبار لغو شد/)).toBeNull();
  expect(state.confirm).not.toHaveBeenCalled();
});
