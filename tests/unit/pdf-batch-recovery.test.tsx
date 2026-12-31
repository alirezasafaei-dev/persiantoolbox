import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PDFDocument } from 'pdf-lib';
import { Blob as NodeBlob } from 'node:buffer';
import { expect, it, vi } from 'vitest';
import CompressPdfPage from '@/features/pdf-tools/compress/compress-pdf';
import type * as WorkerClient from '@/features/pdf-tools/workerClient';
import { trackAnalyticsEvent } from '@/shared/analytics/events';

vi.mock('@/shared/history/recordHistory', () => ({ recordHistory: vi.fn() }));
vi.mock('@/shared/analytics/events', () => ({
  trackAnalyticsEvent: vi.fn(),
  ANALYTICS_EVENTS: { TOOL_COMPLETE: 'tool_complete' },
}));
vi.mock('@/components/features/history/RecentHistoryCard', () => ({ default: () => null }));

type CompressionMessage = { id: string; type: 'compress'; file: ArrayBuffer };
type Reply = {
  id: string;
  type: 'error' | 'result' | 'progress';
  message?: string;
  buffer?: ArrayBuffer;
};
const scope: {
  onmessage?: (event: { data: CompressionMessage }) => Promise<void>;
  postMessage?: (data: Reply) => void;
} = {};
const workerResults: string[] = [];
const widths: number[] = [];
const localURL = URL;

vi.mock('@/features/pdf-tools/workerClient', async (importOriginal) => {
  const actual = await importOriginal<typeof WorkerClient>();
  return {
    ...actual,
    createPdfWorkerClient: () => ({
      terminate() {},
      async request(request: Omit<CompressionMessage, 'id'>) {
        let terminal: Reply | undefined;
        scope.postMessage = (reply) => {
          if (reply.type !== 'progress') {
            terminal = reply;
            workerResults.push(reply.type);
          }
        };
        await scope.onmessage?.({ data: { ...request, id: String(workerResults.length) } });
        if (terminal?.type === 'error') throw new actual.PdfWorkerTaskError(terminal.message);
        if (!terminal?.buffer) throw new Error('Missing worker response');
        return { buffer: terminal.buffer };
      },
    }),
  };
});

async function pdf(name: string, width: number, useObjectStreams = true) {
  const doc = await PDFDocument.create();
  doc.addPage([width, 180]);
  return file(name, Uint8Array.from(await doc.save({ useObjectStreams })).buffer);
}

function file(name: string, data: ArrayBuffer) {
  const fixture = new File([data], name, { type: 'application/pdf' });
  Object.defineProperty(fixture, 'arrayBuffer', { value: async () => data.slice(0) });
  return fixture;
}

it('continues after a corrupt file and reports only the two successful PDFs', async () => {
  vi.stubGlobal('self', scope);
  vi.stubGlobal('Blob', NodeBlob);
  vi.stubGlobal(
    'URL',
    class extends localURL {
      static override createObjectURL(blob: Blob) {
        void blob.arrayBuffer().then(async (bytes) => {
          widths.push(
            (await PDFDocument.load(Uint8Array.from(Buffer.from(bytes)))).getPage(0).getWidth(),
          );
        });
        return `blob:http://localhost/test-${workerResults.length}`;
      }
      static override revokeObjectURL() {}
    },
  );

  try {
    await import('@/features/pdf-tools/workers/pdf-worker');
    expect(scope.onmessage).toBeTypeOf('function');
    const invalid = file('broken.pdf', Uint8Array.from([1, 2, 3, 4]).buffer);
    const files = [await pdf('first.pdf', 155), invalid, await pdf('last.pdf', 320, false)];
    render(<CompressPdfPage />);
    fireEvent.change(screen.getByLabelText('انتخاب فایل PDF'), { target: { files } });
    const firstAttempt = screen.getByRole('button', { name: 'فشرده سازی 3 فایل' });
    fireEvent.click(firstAttempt);
    await waitFor(() => expect(firstAttempt).toBeEnabled());
    expect(workerResults).toEqual(['result', 'error', 'result']);
    await waitFor(() => expect(widths).toEqual([155, 320]));
    expect(screen.getAllByRole('link', { name: /^دانلود$/ })).toHaveLength(2);
    const unchanged = screen.getByText('first.pdf', { exact: false }).closest('div');
    expect(unchanged).toHaveTextContent('حجم کاهش نیافت');
    expect(unchanged).not.toHaveTextContent('↓');
    const smaller = screen.getByText('last.pdf', { exact: false }).closest('div');
    expect(smaller).toHaveTextContent(/\([1-9]\d*\.\d% ↓\)/);
    expect(smaller).not.toHaveTextContent('حجم کاهش نیافت');
    expect(
      screen
        .getByText('broken.pdf', { exact: false })
        .closest('div')
        ?.querySelector('[role=alert]'),
    ).not.toBeNull();
    const fileError = screen
      .getByText('broken.pdf', { exact: false })
      .closest('div')
      ?.querySelector('[role=alert]');
    expect(fileError).toHaveTextContent(/ساختار|خراب|خواندن/);
    expect(fileError).not.toHaveTextContent(
      /Cannot|undefined|parse|line:|offset|Error|No PDF header/i,
    );
    expect(
      screen.getByText('broken.pdf', { exact: false }).closest('div')?.querySelector('a[download]'),
    ).toBeNull();
    expect(trackAnalyticsEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ file_count: 2 }),
    );
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});
