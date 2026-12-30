'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImageJob } from '@/services/image-generation/core.mjs';

import {
  fetchResult,
  requestJob,
  RequestError,
  type Command,
} from '@/features/image-tools/utils/image-generation-client';
const messages: Record<string, string> = {
  disabled: 'تصویرساز هنوز فعال نشده است.',
  unavailable: 'تصویرساز موقتاً در دسترس نیست؛ بعداً دوباره امتحان کنید.',
  not_configured: 'تصویرساز هنوز آماده نشده است.',
  queue_full: 'صف تصویرساز پر است؛ کمی بعد دوباره امتحان کنید.',
  already_running: 'یک درخواست در حال انجام دارید.',
  quota_reached: 'سقف استفادهٔ رایگان رسیده است؛ بعداً دوباره امتحان کنید.',
  invalid_prompt: 'توضیح تصویر باید بین ۸ و ۲۰۰۰ نویسه باشد.',
  not_found: 'این درخواست دیگر در دسترس نیست یا زمان نگهداری آن تمام شده است.',
  signup_required: 'سرویس تصویرساز دسترسی آزاد را متوقف کرده است.',
  captcha_required: 'تصویرساز به بررسی انسانی نیاز دارد؛ تولید متوقف شد.',
  provider_timeout: 'زمان انتظار تمام شد؛ تصویر دریافت نشد.',
  worker_interrupted: 'پردازش قطع شد؛ درخواست خودکار دوباره ارسال نشد.',
  consent_required: 'برای ارسال توضیح تصویر، رضایت خود را تأیید کنید.',
  provider_error: 'تصویرساز خروجی قابل دریافت برنگرداند.',
};
function message(code: string | null, fallback = 'تصویرساز موقتاً در دسترس نیست.') {
  return (code && Object.hasOwn(messages, code) ? messages[code] : undefined) ?? fallback;
}

function jobStatus(job: ImageJob | null) {
  if (!job) {
    return '';
  }
  if (job.status === 'ready') {
    return 'تصویر آماده است.';
  }
  if (job.status === 'cancelled') {
    return 'انتظار شما لغو شد؛ ممکن است سرویس خارجی همچنان پردازش کند.';
  }
  if (job.status === 'error') {
    return message(job.code, 'ساخت تصویر متوقف شد.');
  }
  const elapsed = Math.max(0, Math.floor((Date.now() - job.createdAt) / 1000));
  const stage = job.stage === 'queued' ? 'در صف تصویرساز' : 'در انتظار آماده شدن تصویر';
  return `${stage} — ${elapsed.toLocaleString('fa-IR')} ثانیه`;
}

type FileResult = Awaited<ReturnType<typeof fetchResult>>;
type View = {
  job: ImageJob | null;
  image: FileResult | null;
  available: boolean;
  notice: string;
  reason: string;
};
const empty: View = { job: null, image: null, available: false, notice: '', reason: '' };

function waiting(job: ImageJob | null) {
  return job?.status === 'queued' || job?.status === 'running';
}

function requestFailure(command: Command, error: unknown, downloading: boolean) {
  if (error instanceof RequestError && Object.hasOwn(messages, error.code)) {
    return message(error.code);
  }
  if (downloading) {
    return 'دریافت تصویر ممکن نشد. وضعیت درخواست را دوباره بررسی کنید.';
  }
  if (command.action === 'create') {
    return 'ثبت درخواست تأیید نشد. پیش از ارسال مجدد، وضعیت آخرین درخواست را بررسی کنید.';
  }
  if (command.action === 'cancel') {
    return 'لغو تأیید نشد. وضعیت درخواست را دوباره بررسی کنید.';
  }
  return message('unavailable');
}

export default function AIImageGenerator() {
  const [prompt, setPrompt] = useState('');
  const [consent, setConsent] = useState(false);
  const [view, setView] = useState<View>(empty);
  const [pending, setPending] = useState('در حال بررسی وضعیت تصویرساز…');
  const current = useRef<{ controller: AbortController; action: Command['action'] } | null>(null);
  const previous = useRef<FileResult | null>(null);

  const run = useCallback(async (command: Command) => {
    // Only cancellation can interrupt another operation, and only a status poll.
    if (current.current) {
      if (command.action !== 'cancel' || current.current.action !== 'poll') {
        return;
      }
      current.current.controller.abort();
    }
    const controller = new AbortController();
    const { signal } = controller;
    current.current = { controller, action: command.action };
    if (command.action !== 'poll') {
      setConsent(false);
      if (command.action === 'create') {
        if (previous.current) {
          URL.revokeObjectURL(previous.current.url);
        }
        previous.current = null;
        setView(empty);
        setPending('در حال ثبت درخواست…');
      } else if (command.action === 'cancel') {
        setPending('در حال لغو انتظار…');
      } else {
        setPending('در حال بررسی وضعیت تصویرساز…');
      }
    }
    let downloading = false;
    try {
      const data = await requestJob(command, signal);
      if (signal.aborted) {
        return;
      }
      const { job } = data;
      if (previous.current && (job?.status !== 'ready' || job.id !== previous.current.id)) {
        URL.revokeObjectURL(previous.current.url);
        previous.current = null;
        setView(empty);
      }
      if (job?.status === 'ready' && !previous.current) {
        downloading = true;
        setPending('در حال دریافت و بررسی تصویر…');
        const image = await fetchResult(job.id, signal);
        if (signal.aborted) {
          URL.revokeObjectURL(image.url);
          return;
        }
        previous.current = image;
      }
      const available = data.available && !waiting(job);
      const reason = data.reason && !waiting(job) ? message(data.reason) : '';
      const notice = job ? jobStatus(job) : '';
      setView({ job, image: previous.current, available, notice, reason });
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      const notice = requestFailure(command, error, downloading);
      // A retry reads the latest session-owned job. Never replay a POST.
      setView({ ...empty, notice, image: previous.current });
    } finally {
      if (!signal.aborted) {
        current.current = null;
        setPending('');
      }
    }
  }, []);

  useEffect(() => {
    void run({ action: 'check' });
    return () => {
      current.current?.controller.abort();
      current.current = null;
      if (previous.current) {
        URL.revokeObjectURL(previous.current.url);
      }
      previous.current = null;
    };
  }, [run]);

  const { job, image, available, notice, reason } = view;
  useEffect(() => {
    if (!job || !waiting(job) || pending) {
      return;
    }
    const timer = setTimeout(() => void run({ action: 'poll', id: job.id }), 3000);
    return () => clearTimeout(timer);
  }, [job, pending, run]);

  const busy = Boolean(pending);
  const running = waiting(job);
  const disabled = busy || !available || running;
  const length = prompt.trim().length;
  const canSubmit = !disabled && consent && length >= 8 && length <= 2000;
  const status = pending || notice || reason || 'آمادهٔ دریافت درخواست';
  return (
    <div className="mx-auto max-w-3xl space-y-6" dir="rtl">
      <form
        className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) {
            void run({ action: 'create', prompt, consent: true });
          }
        }}
      >
        <label className="block font-bold" htmlFor="ai-image-prompt">
          توضیح تصویر
        </label>
        <textarea
          id="ai-image-prompt"
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          minLength={8}
          maxLength={2000}
          rows={5}
          required
          disabled={disabled}
          placeholder="مثلاً: یک قوری فیروزه‌ای کنار پنجره، نقاشی آبرنگ"
        />
        <p className="text-sm">
          فارسی یا انگلیسی بنویسید؛ متن فارسی برای تولید تصویر آماده می‌شود.
        </p>
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="size-6 shrink-0 cursor-pointer disabled:cursor-not-allowed"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            required
            disabled={disabled}
          />
          با ارسال توضیح به سرویس خارجی FlatAI برای ساخت تصویر موافقم. اطلاعات محرمانه وارد نمی‌کنم.
        </label>
        <p className="text-sm">این سرویس برای افراد ۱۸ سال و بالاتر است.</p>
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-xl bg-teal-700 px-6 py-3 text-white disabled:opacity-50"
          >
            ساخت تصویر
          </button>
          {running && job ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run({ action: 'cancel', id: job.id })}
              className="rounded-xl border px-4 py-3"
            >
              لغو انتظار
            </button>
          ) : null}
          {!busy && !available && !running && (
            <button
              type="button"
              className="rounded-xl border px-4 py-3"
              onClick={() => void run({ action: 'check' })}
            >
              بررسی دوبارهٔ وضعیت
            </button>
          )}
        </div>
        <p role="status" aria-live="polite">
          {status}
          {!busy && notice && reason && reason !== notice ? (
            <span className="block">{reason}</span>
          ) : null}
        </p>
        <p className="text-sm">
          تولید ممکن است چند دقیقه طول بکشد. تصویر را تا ۳۰ دقیقه پس از ثبت درخواست دانلود کنید.
          بررسی وضعیت، آخرین درخواست این مرورگر را بازیابی می‌کند و توضیحی نمی‌فرستد.
        </p>
      </form>
      {image ? (
        <section className="space-y-4 rounded-2xl border p-6">
          <h2 className="text-xl font-bold">تصویر آخرین درخواست شما</h2>
          {/* Blob comes only from the same-origin session-owned image endpoint. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.url}
            alt="تصویر ساخته‌شده از توضیح شما"
            width={832}
            height={832}
            className="h-auto w-full rounded-xl"
          />
          <a
            href={image.url}
            download={image.filename}
            className="inline-block rounded-xl bg-teal-700 px-6 py-3 text-white"
          >
            دانلود تصویر
          </a>
        </section>
      ) : null}
    </div>
  );
}
