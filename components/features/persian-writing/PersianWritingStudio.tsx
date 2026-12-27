'use client';

import { focusPurchaseTrigger } from '@/components/features/pricing/PurchaseDialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, Button } from '@/components/ui';
import { useToast } from '@/shared/ui/toast-context';
import UpgradeModal from '@/components/features/pricing/UpgradeModal';
import { useExportToken } from '@/shared/hooks/useExportToken';
import { downloadBlob } from '@/lib/contract-tools/export/docx';
import { createWritingDocx } from '@/lib/persian-writing/export-docx';
import Link from 'next/link';
import { useSubscriptionStatus } from '@/shared/hooks/useSubscriptionStatus';
import type { PersianWritingConfig, CleanupResult } from '@/lib/persian-writing/types';
import {
  DEFAULT_CONFIG,
  DISCLAIMER,
  PRIVACY_TEXT,
  FREE_MAX_LENGTH,
  WATERMARK_TEXT,
} from '@/lib/persian-writing/types';
import { applyFixes } from '@/lib/persian-writing/applyFixes';
import {
  saveDraft,
  loadDrafts,
  createDraftId,
  canSaveDraft,
} from '@/lib/persian-writing/draft-storage';

export default function PersianWritingStudio() {
  const { isPremium } = useSubscriptionStatus();
  const exportToken = useExportToken();
  const exporting = useRef(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [config, setConfig] = useState<PersianWritingConfig>(DEFAULT_CONFIG);
  const [result, setResult] = useState<CleanupResult | null>(null);
  const [draftId] = useState(() => createDraftId());
  const [showConfig, setShowConfig] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const { showToast } = useToast();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const drafts = loadDrafts();
    const latest = drafts[drafts.length - 1];
    if (latest) {
      setInputText(latest.originalText);
      setConfig(latest.config);
    }
  }, []);

  useEffect(() => {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
    }
    if (inputText.trim()) {
      autosaveTimer.current = setTimeout(() => {
        if (canSaveDraft()) {
          saveDraft({
            id: draftId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            originalText: inputText,
            config,
          });
        }
      }, 2000);
    }
    return () => {
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current);
      }
    };
  }, [inputText, config, draftId]);

  const isOverLimit = !isPremium && inputText.length > FREE_MAX_LENGTH;
  const charCount = inputText.length;
  const strictBlocked = config.mode === 'strict' && !isPremium;
  useEffect(() => setResult(null), [inputText, config]);

  const handleAnalyze = useCallback(() => {
    if (!inputText.trim() || isOverLimit || strictBlocked) {
      return;
    }
    const r = applyFixes(inputText, config);
    setResult(r);
  }, [inputText, config, isOverLimit, strictBlocked]);

  const handleReset = useCallback(() => {
    setInputText('');
    setResult(null);
    setConfig(DEFAULT_CONFIG);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  const copyText = useCallback(async (output: string) => {
    try {
      await navigator.clipboard.writeText(output);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = output;
      document.body.appendChild(textarea);
      try {
        textarea.select();
        if (!document.execCommand('copy')) {
          throw new Error('Clipboard unavailable');
        }
      } finally {
        textarea.remove();
      }
    }
  }, []);

  const exportResult = useCallback(
    async (format: 'copy' | 'txt' | 'docx', clean: boolean) => {
      if (!result || exporting.current || isOverLimit || strictBlocked) {
        return;
      }
      if (clean && !isPremium) {
        setShowUpgradeModal(true);
        return;
      }
      exporting.current = true;
      setExportLoading(true);
      setExportError(null);
      exportToken.reset();
      let reservationId: string | null = null;
      try {
        if (clean) {
          const authorization = await exportToken.requestToken('writing');
          if (!authorization?.token) {
            setExportError('دسترسی یا اعتبار کافی برای خروجی بدون واترمارک ندارید.');
            return;
          }
          reservationId = authorization.reservationId;
        }
        const text = clean ? result.cleanedText : `${result.cleanedText}\n\n---\n${WATERMARK_TEXT}`;
        if (format === 'copy') {
          await copyText(text);
          showToast('کپی شد', 'success');
        } else if (format === 'docx') {
          const blob = await createWritingDocx(text);
          downloadBlob(blob, 'persian-text-cleaned.docx');
        } else {
          downloadBlob(
            new Blob([text], { type: 'text/plain;charset=utf-8' }),
            'persian-text-cleaned.txt',
          );
        }
        if (reservationId) {
          await exportToken.confirmExport(reservationId);
        }
      } catch {
        if (reservationId) {
          await exportToken.cancelReservation(reservationId);
        }
        setExportError('خروجی ساخته نشد. لطفاً دوباره تلاش کنید.');
        showToast('خروجی انجام نشد', 'error');
      } finally {
        exporting.current = false;
        setExportLoading(false);
      }
    },
    [result, isOverLimit, strictBlocked, isPremium, copyText, exportToken, showToast],
  );

  const toggleConfig = useCallback((key: keyof PersianWritingConfig) => {
    setConfig((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const setMode = useCallback((mode: PersianWritingConfig['mode']) => {
    setConfig((prev) => ({ ...prev, mode }));
  }, []);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold text-(--text-primary)">
            ویرایشگر فارسی پیشرفته
          </h1>
        </div>
        <p className="text-sm text-(--text-muted)">
          پاک‌سازی، استانداردسازی و بهبود نگارش متن فارسی — ویرایش متن در مرورگر
        </p>
      </div>

      <Card className="p-6 space-y-6">
        <div className="space-y-2">
          <label
            htmlFor="persian-input"
            className="block text-sm font-medium text-(--text-primary)"
          >
            متن اصلی
          </label>
          <textarea
            ref={inputRef}
            id="persian-input"
            dir="rtl"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="متن فارسی خود را اینجا وارد کنید..."
            rows={10}
            className="w-full rounded-md border border-(--border-medium) bg-(--surface-1) px-4 py-3 text-sm text-(--text-primary) focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-primary resize-y"
          />
          <div className="flex items-center justify-between">
            <span
              className={`text-xs ${isOverLimit ? 'text-danger font-bold' : 'text-(--text-muted)'}`}
            >
              {charCount.toLocaleString('fa-IR')} کاراکتر
              {!isPremium && <span> / {FREE_MAX_LENGTH.toLocaleString('fa-IR')} (رایگان)</span>}
            </span>
            {isOverLimit ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-danger">از حد مجاز رد شده‌اید.</span>
                <button
                  type="button"
                  onClickCapture={focusPurchaseTrigger}
                  onClick={() => setShowUpgradeModal(true)}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  🎯 ارتقا به نسخه حرفه‌ای
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-(--text-primary)">تنظیمات پاک‌سازی</h2>
            <button
              type="button"
              onClick={() => setShowConfig(!showConfig)}
              className="text-xs text-primary hover:underline"
            >
              {showConfig ? 'بستن' : 'تنظیمات بیشتر'}
            </button>
          </div>

          <div className="flex gap-2 flex-wrap items-center">
            {(['safe', 'standard', 'strict'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setMode(mode)}
                disabled={mode === 'strict' && !isPremium}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-all ${
                  config.mode === mode
                    ? 'bg-primary text-(--text-inverted) border-primary'
                    : 'bg-(--surface-1) text-(--text-secondary) border-(--border-medium) hover:border-primary'
                } ${mode === 'strict' && !isPremium ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {mode === 'safe' && 'ایمن'}
                {mode === 'standard' && 'استاندارد'}
                {mode === 'strict' && 'سخت‌گیرانه'}
                {mode === 'strict' && !isPremium && ' 🔒'}
              </button>
            ))}
            {config.mode === 'strict' && !isPremium && (
              <button
                type="button"
                onClickCapture={focusPurchaseTrigger}
                onClick={() => setShowUpgradeModal(true)}
                className="text-xs font-bold text-primary hover:underline"
              >
                🎯 ارتقا
              </button>
            )}
          </div>

          {showConfig ? (
            <div className="grid gap-2 md:grid-cols-2 rounded-md border border-(--border-light) bg-(--surface-1) p-4">
              {(
                [
                  ['normalizeArabicLetters', 'تبدیل حروف عربی'],
                  ['normalizeDigits', 'تبدیل اعداد'],
                  ['removeExtraSpaces', 'حذف فضاهای اضافی'],
                  ['normalizeLineBreaks', 'نرمال‌سازی خط جدید'],
                  ['fixPunctuationSpacing', 'اصلاح فاصله علائم'],
                  ['normalizePunctuation', 'نرمال‌سازی علائم'],
                  ['detectRepeatedWords', 'شناسایی کلمات تکراری'],
                  ['normalizeZwnj', 'نیم‌فاصله خودکار'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 cursor-pointer text-sm text-(--text-secondary)"
                >
                  <input
                    type="checkbox"
                    checked={config[key]}
                    onChange={() => toggleConfig(key)}
                    className="h-4 w-4 rounded border-(--border-light) text-primary focus:ring-primary"
                  />
                  {label}
                </label>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex gap-3">
          <Button
            onClick={handleAnalyze}
            disabled={!inputText.trim() || isOverLimit || strictBlocked}
          >
            تحلیل و پاک‌سازی
          </Button>
          <Button onClick={handleReset} variant="tertiary">
            بازنشانی
          </Button>
        </div>
      </Card>

      {result ? (
        <Card className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-(--text-primary)">متن پاک‌سازی‌شده</h2>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <Button
              onClick={() => void exportResult('copy', false)}
              disabled={exportLoading}
              variant="secondary"
              className="text-xs"
            >
              کپی با واترمارک (رایگان)
            </Button>
            <Button
              onClick={() => void exportResult('txt', false)}
              disabled={exportLoading}
              variant="secondary"
              className="text-xs"
            >
              دانلود TXT با واترمارک (رایگان)
            </Button>
            <Button
              onClickCapture={isPremium ? undefined : focusPurchaseTrigger}
              onClick={() => void exportResult('copy', true)}
              disabled={exportLoading}
              variant="secondary"
              className="text-xs"
            >
              کپی بدون واترمارک (۱ اعتبار)
            </Button>
            <Button
              onClickCapture={isPremium ? undefined : focusPurchaseTrigger}
              onClick={() => void exportResult('txt', true)}
              disabled={exportLoading}
              variant="secondary"
              className="text-xs"
            >
              دانلود TXT بدون واترمارک (۱ اعتبار)
            </Button>
            <Button
              onClickCapture={isPremium ? undefined : focusPurchaseTrigger}
              onClick={() => void exportResult('docx', true)}
              disabled={exportLoading}
              variant="secondary"
              className="text-xs"
            >
              دانلود Word بدون واترمارک (۱ اعتبار)
            </Button>
          </div>
          {(exportToken.error ?? exportError) ? (
            <div role="alert" className="text-sm text-danger">
              {exportToken.error ?? exportError}{' '}
              <Link href="/account" className="underline">
                حساب و اعتبار
              </Link>
            </div>
          ) : null}

          <div
            dir="rtl"
            className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 text-sm text-(--text-primary) leading-7 whitespace-pre-wrap max-h-96 overflow-y-auto"
          >
            {result.cleanedText}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-2">
              <h3 className="text-sm font-bold text-(--text-primary)">آمار متن</h3>
              <div className="grid grid-cols-2 gap-2 text-xs text-(--text-secondary)">
                <div>
                  کاراکتر:{' '}
                  <span className="font-bold">
                    {result.stats.characters.toLocaleString('fa-IR')}
                  </span>
                </div>
                <div>
                  کلمه:{' '}
                  <span className="font-bold">{result.stats.words.toLocaleString('fa-IR')}</span>
                </div>
                <div>
                  جمله:{' '}
                  <span className="font-bold">
                    {result.stats.sentences.toLocaleString('fa-IR')}
                  </span>
                </div>
                <div>
                  پاراگراف:{' '}
                  <span className="font-bold">
                    {result.stats.paragraphs.toLocaleString('fa-IR')}
                  </span>
                </div>
                <div className="col-span-2">
                  زمان مطالعه:{' '}
                  <span className="font-bold">
                    {result.stats.readingTimeMinutes.toLocaleString('fa-IR')} دقیقه
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-md border border-(--border-light) bg-(--surface-1) p-4 space-y-2">
              <h3 className="text-sm font-bold text-(--text-primary)">موارد شناسایی‌شده</h3>
              {result.issues.length === 0 ? (
                <p className="text-xs text-(--text-muted)">مشکلی شناسایی نشد.</p>
              ) : (
                <div className="space-y-1">
                  {result.issues.map((issue, i) => (
                    <div key={i} className="text-xs text-(--text-secondary)">
                      <span className="font-bold">{issue.category}:</span> {issue.description}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      ) : null}

      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 text-center space-y-2">
        <p className="text-xs text-(--text-muted) leading-5">{PRIVACY_TEXT}</p>
      </div>

      <div className="rounded-lg border border-(--border-light) bg-(--surface-1) p-5 text-center space-y-2">
        <p className="text-xs text-(--text-muted) leading-5">{DISCLAIMER}</p>
      </div>

      {showUpgradeModal ? (
        <UpgradeModal product="writing" onClose={() => setShowUpgradeModal(false)} />
      ) : null}
    </div>
  );
}
