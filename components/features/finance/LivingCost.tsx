'use client';

import { useState, useMemo } from 'react';
import { Card } from '@/components/ui';
import { formatMoneyFa } from '@/shared/utils';

type Category = {
  id: string;
  name: string;
  icon: string;
  items: Array<{ name: string; unit: string }>;
};

function perUnit(unit: string) {
  return unit !== 'ماهانه' && unit !== 'سالانه';
}
const CATEGORIES: Category[] = [
  {
    id: 'housing',
    name: 'مسکن',
    icon: '🏠',
    items: [
      { name: 'اجاره آپارتمان ۱ خوابه', unit: 'ماهانه' },
      { name: 'اجاره آپارتمان ۲ خوابه', unit: 'ماهانه' },
      { name: 'شارژ آپارتمان', unit: 'ماهانه' },
    ],
  },
  {
    id: 'food',
    name: 'خوراک',
    icon: '🍽️',
    items: [
      { name: 'غذای رستوران (۱ وعده)', unit: 'هر وعده' },
      { name: 'سوپرمارکت (خانواده ۴ نفره)', unit: 'ماهانه' },
      { name: 'نان (۱ عدد)', unit: 'هر عدد' },
      { name: 'بنزین (۱ لیتر)', unit: 'هر لیتر' },
    ],
  },
  {
    id: 'transport',
    name: 'حمل‌ونقل',
    icon: '🚗',
    items: [
      { name: 'تاکسی (۱۰ کیلومتر)', unit: 'هر سفر' },
      { name: 'مترو (بلیت تک‌سفره)', unit: 'هر سفر' },
      { name: 'اتوبوس (بلیت)', unit: 'هر سفر' },
    ],
  },
  {
    id: 'utilities',
    name: 'قبوض',
    icon: '💡',
    items: [
      { name: 'برق', unit: 'ماهانه' },
      { name: 'گاز', unit: 'ماهانه' },
      { name: 'آب', unit: 'ماهانه' },
      { name: 'تلفن و اینترنت', unit: 'ماهانه' },
    ],
  },
  {
    id: 'education',
    name: 'آموزش',
    icon: '📚',
    items: [
      { name: 'مدرسه دولتی', unit: 'سالانه' },
      { name: 'کلاس خصوصی', unit: 'ماهانه' },
    ],
  },
  {
    id: 'health',
    name: 'بهداشت',
    icon: '🏥',
    items: [
      { name: 'ویزیت پزشک', unit: 'هر ویزیت' },
      { name: 'دارو', unit: 'ماهانه' },
    ],
  },
];

export default function LivingCostPage() {
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['housing', 'food']);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  const toggleCategory = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
  };

  const setCustomValue = (key: string, value: string) => {
    setCustomValues((prev) => ({ ...prev, [key]: value }));
  };

  const totals = useMemo(() => {
    const monthly: Record<string, number> = {};
    let totalYearly = 0;
    let rents = 0;

    for (const catId of selectedCategories) {
      const cat = CATEGORIES.find((c) => c.id === catId);
      if (!cat) {
        continue;
      }
      monthly[catId] = 0;
      for (const item of cat.items) {
        const key = `${catId}-${item.name}`;
        const raw = customValues[key] ?? '';
        const quantity = customValues[`${key}-count`] ?? '';
        if (!raw && !quantity) {
          continue;
        }
        const amount = Number(raw);
        const count = perUnit(item.unit) ? Number(quantity) : 1;
        if (
          !raw ||
          !Number.isSafeInteger(amount) ||
          amount < 0 ||
          !Number.isSafeInteger(count) ||
          count < 0 ||
          (amount > 0 && !count)
        ) {
          return {
            error:
              'مبلغ را به تومان کامل و تعداد ماهانه را برای هر هزینهٔ واحد وارد کنید. مقدار منفی مجاز نیست.',
          };
        }
        if (catId === 'housing' && item.name.startsWith('اجاره') && amount > 0 && ++rents > 1) {
          return { error: 'فقط یکی از دو اجاره را وارد کنید.' };
        }
        const yearly = amount * count * (item.unit === 'سالانه' ? 1 : 12);
        totalYearly += yearly;
        if (!Number.isSafeInteger(totalYearly)) {
          return { error: 'جمع هزینه بیش از محدودهٔ محاسبهٔ دقیق است.' };
        }
        monthly[catId] += yearly;
      }
    }

    return { monthly, totalMonthly: Math.round(totalYearly / 12), totalYearly };
  }, [selectedCategories, customValues]);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden section-surface p-6 md:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(var(--color-primary-rgb)/0.15),transparent_55%)]" />
        <div className="relative space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-(--text-primary)">
            محاسبه هزینه زندگی
          </h1>
          <p className="text-base md:text-lg text-(--text-muted) leading-relaxed">
            مبلغ‌ها را به تومان وارد کنید. خانه‌های خالی در جمع نمی‌آیند. هزینهٔ سالانه برای میانگین
            ماهانه بر ۱۲ تقسیم می‌شود.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => toggleCategory(cat.id)}
            aria-pressed={selectedCategories.includes(cat.id)}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${selectedCategories.includes(cat.id) ? 'bg-primary text-(--text-inverted)' : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light)'}`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.filter((c) => selectedCategories.includes(c.id)).map((cat) => (
          <Card key={cat.id} className="p-4 space-y-3">
            <h3 className="text-sm font-bold text-(--text-primary)">
              {cat.icon} {cat.name}
            </h3>
            {cat.items.map((item) => {
              const key = `${cat.id}-${item.name}`;
              const customVal = customValues[key];
              const countLabel = `تعداد ماهانه برای ${item.name}`;
              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-(--text-muted)">
                    <span>{item.name}</span>
                    <span>{item.unit}</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={customVal ?? ''}
                    placeholder="مبلغ به تومان"
                    onChange={(e) => setCustomValue(key, e.target.value)}
                    className="w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-xs text-(--text-primary) focus:border-primary focus-visible:outline-2 focus-visible:outline-primary min-h-11"
                    aria-label={item.name}
                  />
                  {perUnit(item.unit) ? (
                    <label className="block text-xs">
                      تعداد ماهانه
                      <input
                        type="number"
                        min="0"
                        step="1"
                        aria-label={countLabel}
                        value={customValues[`${key}-count`] ?? ''}
                        onChange={(e) => setCustomValue(`${key}-count`, e.target.value)}
                        className="mt-1 min-h-11 w-full rounded-md border border-(--border-light) bg-(--surface-1) p-2 text-(--text-primary) focus-visible:outline-2 focus-visible:outline-primary"
                      />
                    </label>
                  ) : null}
                </div>
              );
            })}
            <div className="text-xs font-bold text-primary pt-2 border-t border-(--border-light)">
              {totals.monthly ? (
                <>
                  میانگین ماهانه: {formatMoneyFa(Math.round((totals.monthly[cat.id] ?? 0) / 12))}{' '}
                  تومان
                </>
              ) : null}
            </div>
          </Card>
        ))}
      </div>

      {totals.error ? (
        <p role="alert" className="text-danger">
          {totals.error}
        </p>
      ) : null}
      {totals.totalYearly !== undefined && totals.totalYearly > 0 && (
        <Card className="p-6 border-primary/30 bg-[rgb(var(--color-primary-rgb)/0.05)]">
          <div className="grid gap-4 md:grid-cols-3 text-center">
            <div>
              <div className="text-xs text-(--text-muted)">هزینه ماهانه</div>
              <div className="text-2xl font-bold text-(--text-primary)">
                {formatMoneyFa(totals.totalMonthly)}
              </div>
              <div className="text-xs text-(--text-muted)">تومان</div>
            </div>
            <div>
              <div className="text-xs text-(--text-muted)">هزینه سالانه</div>
              <div className="text-2xl font-bold text-primary">
                {formatMoneyFa(totals.totalYearly)}
              </div>
              <div className="text-xs text-(--text-muted)">تومان</div>
            </div>
            <div>
              <div className="text-xs text-(--text-muted)">تعداد دسته‌بندی</div>
              <div className="text-2xl font-bold text-(--text-primary)">
                {selectedCategories.length}
              </div>
              <div className="text-xs text-(--text-muted)">دسته فعال</div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
