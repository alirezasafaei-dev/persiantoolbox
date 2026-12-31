'use client';

import { useState } from 'react';
import { Card } from '@/components/ui';
import { characterCount } from '@/lib/persian-writing/segmentation';
import { webUrl } from '@/lib/seo-url';

export default function GoogleSnippetPreviewPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');

  const titleLen = characterCount(title);
  const descLen = characterCount(description);
  const titleWarn = titleLen < 30 || titleLen > 65;
  const descWarn = descLen < 80 || descLen > 165;

  const displayTitle = title || 'عنوان صفحه شما اینجا نمایش داده می‌شود';
  const displayDesc =
    description || 'توضیحات متا در اینجا ظاهر می‌شود. گوگل ممکن است آن را کوتاه یا بازنویسی کند.';
  const parsed = webUrl(url);
  const invalid = !!url.trim() && !parsed;
  const displayUrl = parsed?.href.replace(/^https?:\/\//, '') ?? '';

  const reset = () => {
    setTitle('');
    setDescription('');
    setUrl('');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-8 [overflow-wrap:anywhere]" dir="rtl">
      <div>
        <h1 className="text-3xl font-bold text-(--text-primary) mb-2">پیش‌نمایش اسنیپت گوگل</h1>
        <p className="text-(--text-muted)">
          عنوان، توضیحات متا و URL را وارد کنید و پیش‌نمایش تقریبی ظاهر در نتایج گوگل (دسکتاپ و
          موبایل) را ببینید.
        </p>
        <div className="mt-2 text-xs text-(--text-muted)">پردازش کاملاً محلی • بدون ارسال داده</div>
      </div>

      <Card className="p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1" htmlFor="snippet-title">
              عنوان صفحه (Title)
            </label>
            <input
              type="text"
              id="snippet-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان جذاب و دقیق صفحه"
              className="w-full rounded border border-(--border-light) bg-(--surface-1) p-3 text-sm focus:outline-hidden focus:ring-1"
              aria-label="عنوان"
            />
            <div className="text-xs mt-1 text-(--text-muted)">
              طول: {titleLen} کاراکتر {titleLen && titleWarn ? 'خارج از بازهٔ ۳۰ تا ۶۵' : null}
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1" htmlFor="snippet-url">
              آدرس (URL)
            </label>
            <input
              type="text"
              id="snippet-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full rounded border border-(--border-light) bg-(--surface-1) p-3 text-sm focus:outline-hidden focus:ring-1"
              aria-label="URL"
              placeholder="https://example.com/page"
              dir="ltr"
              autoComplete="off"
              aria-invalid={invalid}
              aria-describedby={invalid ? 'url-help' : undefined}
            />
            {invalid ? (
              <p id="url-help" role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
                نشانی کامل صفحه را با http:// یا https:// وارد کنید.
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1" htmlFor="snippet-description">
            توضیحات متا (Meta Description)
          </label>
          <textarea
            id="snippet-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="توضیح کوتاه و جذاب برای نمایش در نتایج جستجو"
            className="w-full rounded border border-(--border-light) bg-(--surface-1) p-3 text-sm focus:outline-hidden focus:ring-1"
            aria-label="توضیحات متا"
          />
          <div className="text-xs mt-1 text-(--text-muted)">
            طول: {descLen} کاراکتر {descLen && descWarn ? 'خارج از بازهٔ ۸۰ تا ۱۶۵' : null}
          </div>
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={reset} className="px-4 py-2 rounded border text-sm">
            پاک کردن
          </button>
        </div>
      </Card>

      <div>
        <h2 className="font-semibold mb-3">پیش‌نمایش دسکتاپ (تقریبی)</h2>
        <div className="border border-(--border-light) rounded p-4 bg-(--surface-1) text-(--text-primary) max-w-[600px]">
          <div className="text-blue-800 dark:text-blue-300 text-xl leading-tight">
            {displayTitle}
          </div>
          <div className="text-emerald-800 dark:text-emerald-300 text-sm mt-0.5">
            <bdi dir="ltr">{displayUrl}</bdi>
          </div>
          <div className="text-(--text-secondary) text-sm mt-0.5 line-clamp-2">{displayDesc}</div>
        </div>
      </div>

      <div>
        <h2 className="font-semibold mb-3">پیش‌نمایش موبایل (تقریبی)</h2>
        <div className="border border-(--border-light) rounded p-3 bg-(--surface-1) text-(--text-primary) max-w-[360px]">
          <div className="text-blue-800 dark:text-blue-300 text-base leading-snug">
            {displayTitle}
          </div>
          <div className="text-emerald-800 dark:text-emerald-300 text-xs mt-0.5 truncate">
            <bdi dir="ltr">{displayUrl}</bdi>
          </div>
          <div className="text-(--text-secondary) text-xs mt-0.5 line-clamp-3">{displayDesc}</div>
        </div>
      </div>

      <Card className="p-4 text-sm">
        <div className="font-semibold mb-1">راهنما</div>
        <ul className="list-disc pr-5 space-y-1 text-(--text-secondary)">
          <li>بازهٔ پیشنهادی برای ویرایش عنوان ۵۰ تا ۶۰ کاراکتر است.</li>
          <li>برای شروع می‌توانید توضیحی با ۱۲۰ تا ۱۶۰ کاراکتر بنویسید.</li>
          <li>این پیش‌نمایش تقریبی است. گوگل ممکن است عنوان یا توضیح را تغییر دهد.</li>
        </ul>
      </Card>

      <div className="text-xs text-(--text-muted)">
        تمام پردازش‌ها در مرورگر شما انجام می‌شود. حریم خصوصی حفظ شده است.
      </div>
    </div>
  );
}
