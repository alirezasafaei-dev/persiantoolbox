export type OcrInput = {
  file: File;
  language: 'mixed' | 'fas' | 'eng';
  layout: 'block' | 'line';
};
export type OcrMessage =
  | { type: 'progress'; progress: number }
  | { type: 'result'; text: string }
  | { type: 'error' };

export function cleanOcrText(text: string) {
  return text
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '')
    .normalize('NFC')
    .trim();
}

// Keep a cancellable handle even while Tesseract is initializing its own worker.
export function startOcr(
  input: OcrInput,
  onMessage: (message: OcrMessage | { type: 'timeout' }) => void,
) {
  const worker = new Worker(new URL('./workers/persian-ocr.worker.ts', import.meta.url), {
    type: 'module',
  });
  let active = true;
  const timer = setTimeout(() => receive({ type: 'timeout' }), 90000);
  function stop() {
    if (!active) {
      return;
    }
    active = false;
    clearTimeout(timer);
    worker.terminate();
  }
  function receive(message: OcrMessage | { type: 'timeout' }) {
    if (!active) {
      return;
    }
    if (message.type !== 'progress') {
      stop();
    }
    onMessage(message);
  }
  worker.onmessage = ({ data }: MessageEvent<OcrMessage>) => receive(data);
  worker.onerror = (event) => {
    event.preventDefault();
    receive({ type: 'error' });
  };
  worker.onmessageerror = () => receive({ type: 'error' });
  try {
    worker.postMessage(input);
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
