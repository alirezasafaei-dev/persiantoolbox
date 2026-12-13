'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  catalogAccessTypes,
  catalogReviewIsStale,
  catalogStatuses,
  parseCatalogCard,
  type CatalogAccessType,
  type CatalogCard,
  type CatalogStatus,
} from '@/lib/ai/catalog-card';

type Record = CatalogCard & { version: number };
type Editor = { card: CatalogCard; version: number; isNew: boolean };

const accessLabels: { [key in CatalogAccessType]: string } = {
  free: 'رایگان',
  'limited-free': 'رایگان با محدودیت',
  'recurring-credits': 'اعتبار دوره‌ای',
  'one-time-credits': 'اعتبار یک‌باره',
  trial: 'دوره آزمایشی',
  paid: 'پولی',
  'open-source': 'متن‌باز',
  unknown: 'نامشخص',
};

const statusLabels: { [key in CatalogStatus]: string } = {
  draft: 'پیش‌نویس',
  published: 'منتشرشده',
  inactive: 'غیرفعال',
};

const textFields = [
  { key: 'id', label: 'شناسه انگلیسی', max: 64, dir: 'ltr' },
  { key: 'name', label: 'نام ابزار', max: 100 },
  { key: 'category', label: 'دسته', max: 80 },
  { key: 'url', label: 'نشانی رسمی ابزار', max: 2048, dir: 'ltr', type: 'url' },
  { key: 'source', label: 'نشانی منبع رسمی شرایط پلن', max: 2048, dir: 'ltr', type: 'url' },
  {
    key: 'guideSlug',
    label: 'شناسه راهنمای منتشرشده (اختیاری)',
    max: 120,
    dir: 'ltr',
    optional: true,
  },
  { key: 'regionNote', label: 'وضعیت دسترسی منطقه‌ای (اختیاری)', max: 300, optional: true },
  {
    key: 'regionSource',
    label: 'منبع رسمی دسترسی منطقه‌ای',
    max: 2048,
    dir: 'ltr',
    type: 'url',
    optional: true,
  },
] as const;

const fieldLabels = new Map<string, string>([
  ...textFields.map(({ key, label }) => [key, label] as const),
  ['description', 'توضیح ابزار'],
  ['plan', 'شرایط و محدودیت پلن'],
  ['reviewedOn', 'تاریخ بررسی منبع'],
  ['access', 'نوع دسترسی'],
  ['publishedAccess', 'نوع دسترسی رایگان قابل انتشار'],
  ['status', 'وضعیت'],
]);

const control = 'mt-1 w-full rounded-md border border-(--border-light) bg-(--surface-1) px-3 py-2';
const button = 'rounded-md border border-(--border-light) px-3 py-2 text-sm disabled:opacity-50';
const endpoint = '/api/admin/discover-catalog';

function today() {
  return new Date().toISOString().slice(0, 10);
}

function emptyEditor(): Editor {
  return {
    version: 0,
    isNew: true,
    card: {
      id: '',
      name: '',
      category: '',
      description: '',
      plan: '',
      url: '',
      source: '',
      access: 'unknown',
      status: 'draft',
      reviewedOn: '',
      guideSlug: null,
    },
  };
}

function invalidFields(errors: string[]) {
  return `این موارد را بررسی کنید. ${errors.map((error) => fieldLabels.get(error) ?? 'اطلاعات کارت').join('، ')}`;
}

export default function DiscoverCatalogAdmin() {
  const [cards, setCards] = useState<Record[] | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadCards(signal?: AbortSignal) {
    setError('');
    setWorking(true);
    try {
      const response = await fetch(endpoint, { signal: signal ?? null });
      if (!response.ok) {
        setError(
          response.status === 401 || response.status === 403
            ? 'دسترسی مدیر برای مدیریت کاتالوگ لازم است.'
            : 'بارگذاری کاتالوگ انجام نشد.',
        );
        return;
      }
      const data: { cards: Record[] } = await response.json();
      setCards(data.cards);
    } catch {
      if (!signal?.aborted) {
        setError('ارتباط با کاتالوگ برقرار نشد.');
      }
    } finally {
      if (!signal?.aborted) {
        setWorking(false);
      }
    }
  }

  useEffect(() => {
    const request = new AbortController();
    void loadCards(request.signal);
    return () => request.abort();
  }, []);

  function change<K extends keyof CatalogCard>(key: K, value: CatalogCard[K]) {
    setEditor((current) =>
      current ? { ...current, card: { ...current.card, [key]: value } } : null,
    );
    setNotice('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || working) {
      return;
    }
    setError('');
    setNotice('');
    const parsed = parseCatalogCard(editor.card);
    if (!parsed.ok) {
      setError(invalidFields(parsed.errors));
      return;
    }

    setWorking(true);
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card: parsed.card, version: editor.version }),
      });
      if (response.status === 409) {
        setError(
          'نسخهٔ کارت تغییر کرده یا نشانی ابزار تکراری است. می‌توانید فهرست را تازه کنید و پیش‌نویس فعلی را نگه دارید.',
        );
        return;
      }
      if (response.status === 401 || response.status === 403) {
        setError('دسترسی مدیر برای ذخیره لازم است.');
        return;
      }
      const data: { card?: Record; errors?: string[] } = await response.json();
      if (!response.ok || !data.card) {
        setError(data.errors ? invalidFields(data.errors) : 'ذخیرهٔ کارت انجام نشد.');
        return;
      }
      const saved = data.card;
      setCards((current) => [...(current ?? []).filter(({ id }) => id !== saved.id), saved]);
      setEditor({ card: saved, version: saved.version, isNew: false });
      setNotice(`کارت با وضعیت «${statusLabels[saved.status]}» ذخیره شد.`);
    } catch {
      setError('پاسخ ذخیره دریافت نشد. برای دیدن آخرین نسخه فهرست را تازه کنید.');
    } finally {
      setWorking(false);
    }
  }

  return (
    <section dir="rtl" className="mx-auto max-w-5xl space-y-5 text-(--text-primary)">
      <h1 className="text-2xl font-black">مدیریت کاتالوگ هوش مصنوعی</h1>
      <div className="flex flex-wrap gap-2">
        <button
          className={button}
          type="button"
          disabled={!cards || !!editor || working}
          onClick={() => setEditor(emptyEditor())}
        >
          کارت جدید
        </button>
        <button
          className={button}
          type="button"
          disabled={working}
          onClick={() => void loadCards()}
        >
          تازه‌سازی فهرست
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
      {!cards && working ? <p role="status">در حال بارگذاری کارت‌ها</p> : null}
      {cards?.length === 0 && <p>کاتالوگ کارتی ندارد.</p>}
      {cards && cards.length > 0 ? (
        <ul className="divide-y divide-(--border-light) rounded-md border border-(--border-light)">
          {cards.map((card) => (
            <li key={card.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div>
                <bdi className="font-bold">{card.name}</bdi>
                <p className="text-sm text-(--text-muted)">
                  {card.category} · {statusLabels[card.status]} ·{' '}
                  <time dateTime={card.reviewedOn}>
                    <bdi>{card.reviewedOn}</bdi>
                  </time>
                  {catalogReviewIsStale(card.reviewedOn, today()) && ' · نیازمند بازبینی'}
                </p>
              </div>
              <button
                type="button"
                className={button}
                disabled={working || !!editor}
                aria-label={`ویرایش ${card.name}`}
                onClick={() => {
                  setNotice('');
                  setEditor({ card, version: card.version, isNew: false });
                }}
              >
                ویرایش
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {editor ? (
        <form onSubmit={save} className="space-y-4 rounded-md border border-(--border-light) p-4">
          <h2 className="font-bold">{editor.isNew ? 'کارت جدید' : `ویرایش ${editor.card.name}`}</h2>
          <fieldset disabled={working} className="grid gap-4 md:grid-cols-2">
            {textFields.map((field) => (
              <label key={field.key}>
                {field.label}
                <input
                  className={control}
                  dir={'dir' in field ? field.dir : 'auto'}
                  type={'type' in field ? field.type : 'text'}
                  required={!('optional' in field)}
                  readOnly={field.key === 'id' && !editor.isNew}
                  maxLength={field.max}
                  value={editor.card[field.key] ?? ''}
                  onChange={(event) =>
                    change(
                      field.key,
                      field.key === 'guideSlug' ? event.target.value || null : event.target.value,
                    )
                  }
                />
              </label>
            ))}
            <label>
              توضیح ابزار
              <textarea
                className={control}
                required
                maxLength={400}
                value={editor.card.description}
                onChange={(event) => change('description', event.target.value)}
              />
            </label>
            <label>
              شرایط و محدودیت پلن
              <textarea
                className={control}
                required
                maxLength={600}
                value={editor.card.plan}
                onChange={(event) => change('plan', event.target.value)}
              />
            </label>
            <label>
              تاریخ بررسی منبع
              <input
                className={control}
                type="date"
                required
                max={today()}
                value={editor.card.reviewedOn}
                onChange={(event) => change('reviewedOn', event.target.value)}
              />
            </label>
            <div>
              <label htmlFor="discover-catalog-access">نوع دسترسی</label>
              <select
                id="discover-catalog-access"
                className={control}
                value={editor.card.access}
                onChange={(event) => change('access', event.target.value as CatalogAccessType)}
              >
                {catalogAccessTypes.map((option) => (
                  <option key={option} value={option}>
                    {accessLabels[option]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="discover-catalog-status">وضعیت</label>
              <select
                id="discover-catalog-status"
                className={control}
                value={editor.card.status}
                onChange={(event) => change('status', event.target.value as CatalogStatus)}
              >
                {catalogStatuses.map((option) => (
                  <option key={option} value={option}>
                    {statusLabels[option]}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className={`${button} border-primary text-primary`}
              disabled={working}
            >
              ذخیرهٔ کارت
            </button>
            <button
              type="button"
              className={button}
              disabled={working}
              onClick={() => {
                setEditor(null);
                setError('');
                setNotice('');
              }}
            >
              بستن ویرایشگر
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
