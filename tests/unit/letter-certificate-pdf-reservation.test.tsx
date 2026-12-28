import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import FormalLetterForm from '@/components/features/formal-letter/FormalLetterForm';
import WorkCertificateForm from '@/components/features/work-certificate/WorkCertificateForm';

vi.mock('@/shared/hooks/useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => ({ isPremium: true }),
}));

const state = vi.hoisted(() => ({
  reserve: vi.fn(),
  confirm: vi.fn(),
  cancel: vi.fn(),
  download: vi.fn(),
}));

vi.mock('@/shared/hooks/useExportToken', () => ({
  useExportToken: () => ({
    requestToken: state.reserve,
    confirmExport: state.confirm,
    cancelReservation: state.cancel,
    reset: vi.fn(),
  }),
}));
vi.mock('@/lib/document-pdf/download', () => ({ downloadDocumentPdf: state.download }));
function seedDraft(type: string, data: object) {
  const identity = { id: 'synthetic', createdAt: '2026-11-13', updatedAt: '2026-11-13' };
  localStorage.setItem(
    `persian-tools.${type}.v1`,
    JSON.stringify([{ ...identity, data, selectedPremiumParagraphs: [] }]),
  );
  sessionStorage.setItem(
    `persian-tools.document-tab.v1.${type}`,
    JSON.stringify({ mode: 'device', id: identity.id }),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  seedDraft('work-certificate', {
    employeeName: 'Synthetic Employee',
    employerName: 'Synthetic Employer',
    position: 'Engineer',
    startDate: '2025-01-01',
    isCurrent: true,
    issuerName: 'Synthetic Issuer',
    issuerPosition: 'HR Manager',
    certificateDate: '2026-11-13',
    templateId: 'formal',
  });
  seedDraft('formal-letter', {
    senderName: 'Synthetic Sender',
    recipientName: 'Synthetic Recipient',
    letterType: 'request',
    subject: 'Synthetic subject',
    salutation: 'Greetings',
    body: 'Synthetic body',
    closing: 'Thank you',
    letterDate: '2026-11-13',
    additionalParagraphs: [],
    templateId: 'formal',
  });
  state.reserve.mockResolvedValue({ reservationId: 'synthetic-reservation' });
  state.confirm.mockResolvedValue(true);
  state.cancel.mockResolvedValue(true);
});

it('associates the formal letter controls with their visible labels', () => {
  render(<FormalLetterForm />);

  expect(screen.getByRole('textbox', { name: 'موضوع *' })).toHaveValue('Synthetic subject');
  expect(screen.getByRole('textbox', { name: 'متن نامه *' })).toHaveValue('Synthetic body');
  expect(screen.getByLabelText('تاریخ *')).toHaveValue('2026-11-13');

  const signatureInput = screen.getByLabelText('انتخاب تصویر امضا');
  expect(signatureInput.id).not.toBe('');
  expect(screen.getByText('تصویر امضا', { selector: 'label' })).toHaveAttribute(
    'for',
    signatureInput.id,
  );
});

it.each([
  ['work-certificate', WorkCertificateForm],
  ['formal-letter', FormalLetterForm],
] as const)(
  '%s cancels a failed PDF and confirms a successful retry once',
  async (product, Form) => {
    render(<Form />);
    fireEvent.click(screen.getByRole('button', { name: 'دانلود' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }));
    const button = screen.getByRole('button', { name: /PDF/ });
    state.download.mockRejectedValueOnce(new Error('font failed'));
    fireEvent.click(button);
    await waitFor(() => expect(state.cancel).toHaveBeenCalledWith('synthetic-reservation'));
    expect(state.confirm).not.toHaveBeenCalled();
    expect(state.reserve).toHaveBeenCalledWith(product);
    await waitFor(() => expect(button).toBeEnabled());

    let finish = () => {};
    state.download.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(state.download).toHaveBeenCalledTimes(2));
    expect(state.reserve).toHaveBeenCalledTimes(2);
    expect(state.confirm).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(state.confirm).toHaveBeenCalledWith('synthetic-reservation'));
    expect(state.confirm).toHaveBeenCalledTimes(1);
  },
);

it.each([
  ['formal-letter', FormalLetterForm],
  ['work-certificate', WorkCertificateForm],
] as const)('explains the one-credit %s download before entry', (_product, Form) => {
  render(<Form />);
  const disclosure = screen.getByRole('note', { name: 'شرایط دریافت فایل' });
  expect(disclosure).toHaveTextContent('۱ اعتبار');
  expect(disclosure).toHaveTextContent('HTML');
  expect(disclosure).toHaveTextContent('رایگان');
});
