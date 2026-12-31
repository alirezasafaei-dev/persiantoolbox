import { createWorker, PSM } from 'tesseract.js';
import type { OcrInput, OcrMessage } from '../ocr';

const send = (message: OcrMessage) => self.postMessage(message);
const fail = () => send({ type: 'error' });
const asset = (name: string) => new URL(`/ocr/v7/${name}`, self.location.origin).href;

async function extract({ file, language, layout }: OcrInput) {
  const worker = await createWorker(language === 'mixed' ? 'fas+eng' : language, undefined, {
    workerPath: asset('worker.min.js'),
    corePath: asset('core'),
    langPath: asset('lang'),
    workerBlobURL: false,
    errorHandler: fail,
    logger: ({ status, progress }) => {
      if (status === 'recognizing text') {
        send({ type: 'progress', progress: Math.round(progress * 100) });
      }
    },
  });
  try {
    if (layout === 'line') {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    }
    const { data } = await worker.recognize(file);
    send({ type: 'result', text: data.text });
  } finally {
    await worker.terminate();
  }
}

self.onmessage = ({ data }: MessageEvent<OcrInput>) => {
  void extract(data).catch(fail);
};
