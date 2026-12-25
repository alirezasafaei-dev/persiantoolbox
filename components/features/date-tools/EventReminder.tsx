'use client';

import { useState, useEffect } from 'react';
import { Card, Button } from '@/components/ui';
import {
  daysUntil,
  displayEventDate,
  parseEventDate,
  parseStoredEvents,
  saveEventList,
  STORAGE_KEY,
  type LocalEvent,
} from '@/features/date-tools/event-reminder';

const inputClass =
  'min-h-11 w-full min-w-0 mt-1 rounded-md border border-(--border-light) bg-(--surface-1) p-3 text-sm focus:border-primary focus:outline-hidden';
export default function EventReminderPage() {
  const [events, setEvents] = useState<LocalEvent[]>([]);
  const [ready, setReady] = useState(false);
  const [stored, setStored] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [form, setForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [mode, setMode] = useState<'jalali' | 'gregorian'>('jalali');
  const [description, setDescription] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const values = parseStoredEvents(raw);
        setEvents(values);
        setStored(raw);
        setReady(true);
        setError('');
      } catch {
        setReady(false);
        setError(
          'اطلاعات ذخیره‌شده قابل خواندن نیست. برای جلوگیری از حذف اطلاعات، تغییرات غیرفعال شد.',
        );
      }
    };
    const changed = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) {
        load();
      }
    };
    load();
    window.addEventListener('storage', changed);
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    const refresh = () => setNow(new Date());
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', changed);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
  const save = (next: LocalEvent[]) => {
    if (!ready) {
      return false;
    }
    try {
      if (localStorage.getItem(STORAGE_KEY) !== stored) {
        throw new Error('Concurrent change');
      }
      saveEventList(localStorage, next);
      setStored(JSON.stringify(next));
      setEvents(next);
      setError('');
      return true;
    } catch {
      setError(
        'ذخیره نشد. فضای مرورگر و تغییرات در زبانه‌های دیگر را بررسی کنید؛ اطلاعات قبلی بدون تغییر ماند.',
      );
      return false;
    }
  };
  const reset = () => {
    setTitle('');
    setDate('');
    setDescription('');
    setMode('jalali');
    setEditing(null);
    setForm(false);
  };
  const edit = (e: LocalEvent) => {
    setEditing(e.id);
    setTitle(e.title);
    setDate(e.date);
    setMode('gregorian');
    setDescription(e.description);
    setForm(true);
  };
  const submit = () => {
    const normalized = parseEventDate(date, mode);
    if (!title.trim()) {
      setError('عنوان رویداد را وارد کنید.');
      return;
    }
    if (!normalized) {
      setError('تاریخ معتبر را به شکل سال/ماه/روز وارد کنید.');
      return;
    }
    const existing = editing ? events.find((e) => e.id === editing) : undefined;
    if (editing && !existing) {
      setError('رویداد برای ویرایش یافت نشد.');
      return;
    }
    const entry: LocalEvent = {
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? Date.now(),
      title: title.trim(),
      date: normalized,
      description: description.trim(),
    };
    if (save(existing ? events.map((e) => (e.id === entry.id ? entry : e)) : [...events, entry])) {
      reset();
    }
  };
  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
          فهرست رویدادها و روزشمار
        </h1>
        <p className="mt-4 text-base md:text-lg text-(--text-muted)">
          رویدادها فقط در همین مرورگر ذخیره می‌شوند و فاصله روز تا رویداد بر اساس تاریخ تهران نمایش
          داده می‌شود. این ابزار اعلان، پیام یا یادآوری پس‌زمینه ارسال نمی‌کند.
        </p>
      </section>
      {error ? (
        <p role="alert" className="rounded-md border border-danger/40 p-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="text-sm text-(--text-muted)">{events.length} رویداد ثبت شده</div>
        <Button
          className="min-h-11"
          disabled={!ready}
          onClick={() => (form ? reset() : setForm(true))}
        >
          {form ? 'بستن' : '+ افزودن رویداد'}
        </Button>
      </div>
      {form && ready ? (
        <Card className="p-4 sm:p-6 space-y-4">
          <h2 className="text-lg font-semibold">{editing ? 'ویرایش رویداد' : 'رویداد جدید'}</h2>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div>
              <label htmlFor="event-title" className="text-sm">
                عنوان رویداد
              </label>
              <input
                id="event-title"
                className={inputClass}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: جلسه مهم"
              />
            </div>
            <div>
              <label htmlFor="event-calendar" className="text-sm">
                نوع تاریخ
              </label>
              <select
                id="event-calendar"
                className={inputClass}
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as typeof mode);
                  setDate('');
                }}
              >
                <option value="jalali">شمسی</option>
                <option value="gregorian">میلادی</option>
              </select>
            </div>
            <div>
              <label htmlFor="event-date" className="text-sm">
                تاریخ رویداد (سال/ماه/روز)
              </label>
              <input
                id="event-date"
                type="text"
                inputMode="text"
                dir="ltr"
                className={inputClass}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder={mode === 'jalali' ? '۱۴۰۵/۱۰/۰۵' : '2026/12/26'}
              />
            </div>
            <div>
              <label htmlFor="event-desc" className="text-sm">
                توضیحات (اختیاری)
              </label>
              <input
                id="event-desc"
                className={inputClass}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <Button type="submit" className="min-h-11">
              {editing ? 'ذخیره تغییرات' : 'افزودن'}
            </Button>
          </form>
        </Card>
      ) : null}
      {([false, true] as const).map((past) => {
        const list = sorted.filter((e) => daysUntil(e.date, now) < 0 === past);
        if (!list.length) {
          return null;
        }
        return (
          <section key={String(past)} className="space-y-3">
            <h2 className="font-bold text-lg">
              {past ? 'رویدادهای گذشته' : 'رویدادهای آینده و امروز'}
            </h2>
            {list.map((event) => {
              const days = daysUntil(event.date, now);
              return (
                <Card key={event.id} className="p-4 space-y-3">
                  <div className="min-w-0 break-words space-y-1">
                    <h3 className="font-bold">{event.title || 'بدون عنوان'}</h3>
                    <p className="text-sm">
                      <bdi>{displayEventDate(event.date)}</bdi>
                      {displayEventDate(event.date) !== event.date ? (
                        <span>
                          {' '}
                          شمسی (<bdi>{event.date}</bdi>)
                        </span>
                      ) : (
                        <span> میلادی</span>
                      )}
                    </p>
                    {event.description ? (
                      <p className="text-sm text-(--text-muted)">{event.description}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">
                      {days === 0 ? 'امروز' : days < 0 ? `${-days} روز پیش` : `${days} روز دیگر`}
                    </span>
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => edit(event)}
                      className="min-h-11 px-3 text-sm underline"
                    >
                      ویرایش
                    </button>
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => setDeleteId(event.id)}
                      className="min-h-11 px-3 text-sm text-danger underline"
                    >
                      حذف
                    </button>
                  </div>
                  {deleteId === event.id && (
                    <div className="space-y-2">
                      <p>این رویداد حذف شود؟</p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          className="min-h-11"
                          onClick={() => {
                            if (save(events.filter((e) => e.id !== event.id))) {
                              setDeleteId(null);
                              if (editing === event.id) {
                                reset();
                              }
                            }
                          }}
                        >
                          تأیید حذف
                        </Button>
                        <Button className="min-h-11" onClick={() => setDeleteId(null)}>
                          انصراف
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </section>
        );
      })}
      {ready && events.length === 0 ? (
        <Card className="p-6 text-center">هنوز رویدادی ثبت نشده است</Card>
      ) : null}
    </div>
  );
}
