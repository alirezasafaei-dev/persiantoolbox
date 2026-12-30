'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Card, EmptyState } from '@/components/ui';
import PageHero from '@/shared/ui/PageHero';

import { getCategoryLinks } from '@/lib/category-catalog';

const labels: Record<
  string,
  { title: string; icon: string; category: string; description?: string }
> = {
  'word-counter': { title: 'شمارشگر کلمات', icon: '🔢', category: 'edit' },
  'number-converter': {
    title: 'تبدیل اعداد',
    icon: '🔢',
    category: 'convert',
    description: 'تبدیل رقم‌ها بین فارسی، انگلیسی و عربی',
  },
  'remove-spaces': { title: 'حذف فاصله‌های اضافی', icon: '✂️', category: 'edit' },
  'case-converter': { title: 'تبدیل حروف', icon: '🔤', category: 'edit' },
  'extract-info': { title: 'استخراج اطلاعات', icon: '🔍', category: 'extract' },
  'address-fa-to-en': {
    title: 'تبدیل آدرس فارسی',
    icon: '🌍',
    category: 'convert',
    description: 'برگردان نشانی فارسی به حروف لاتین با امکان بازبینی',
  },
  signature: {
    title: 'امضای آنلاین',
    icon: '✍️',
    category: 'professional',
    description: 'رسم امضا و دانلود تصویر PNG شفاف یا سفید',
  },
  'json-formatter': { title: 'مرتب‌سازی JSON', icon: '📑', category: 'edit' },
  'hash-generator': { title: 'تولید هش', icon: '#', category: 'professional' },
  'base64-tool': { title: 'تبدیل Base64', icon: '🔄', category: 'convert' },
};
const textTools = getCategoryLinks('text-tools').map((tool) => ({
  ...tool,
  category: 'professional',
  icon: '📝',
  ...labels[tool.id],
}));

const categories = [
  { id: 'all', name: 'همه ابزارها', icon: '🛠️' },
  { id: 'edit', name: 'ویرایش متن', icon: '✂️' },
  { id: 'convert', name: 'تبدیل', icon: '🔄' },
  { id: 'extract', name: 'استخراج', icon: '🔍' },
  { id: 'professional', name: 'حرفه‌ای', icon: '💼' },
];

export default function TextToolsPage() {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filteredTools = textTools.filter((tool) => {
    return selectedCategory === 'all' || tool.category === selectedCategory;
  });

  return (
    <div className="space-y-10">
      <PageHero
        title="ابزارهای متنی آنلاین"
        description="مجموعه ابزارهای کاربردی برای ویرایش، تبدیل و استخراج اطلاعات از متن فارسی و انگلیسی."
        gradient="info"
        badges={[
          { text: 'شمارش و ویرایش', color: 'info' },
          { text: 'تبدیل و استخراج', color: 'primary' },
          { text: 'امضا و ابزارهای فنی', color: 'success' },
        ]}
      />

      <Card className="p-6">
        <p className="text-sm text-(--text-muted)">
          دسته موردنظر را انتخاب کنید و مستقیم وارد ابزار شوید.
        </p>
      </Card>

      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            type="button"
            key={category.id}
            onClick={() => setSelectedCategory(category.id)}
            aria-pressed={selectedCategory === category.id}
            aria-label={`فیلتر بر اساس دسته ${category.name}`}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-all duration-(--motion-fast) ${
              selectedCategory === category.id
                ? 'bg-primary text-(--text-inverted) shadow-medium'
                : 'bg-(--surface-1) text-(--text-primary) border border-(--border-light) hover:bg-(--bg-subtle)'
            }`}
          >
            <span className="ms-2">{category.icon}</span>
            {category.name}
          </button>
        ))}
      </div>

      {filteredTools.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTools.map((tool) => (
            <Card
              key={tool.id}
              className="group transition-all duration-(--motion-medium) hover:shadow-strong hover:-translate-y-1"
            >
              <Link
                href={tool.path}
                prefetch={false}
                className="block p-6 text-center"
                aria-label={`شروع ${tool.title}`}
              >
                <div className="text-4xl mb-4 transition-transform duration-(--motion-fast) group-hover:scale-110">
                  {tool.icon}
                </div>
                <div className="flex items-center justify-center gap-2 mb-2">
                  <h3 className="text-lg font-bold transition-colors duration-(--motion-fast) text-(--text-primary) group-hover:text-primary">
                    {tool.title}
                  </h3>
                </div>
                <p className="text-sm text-(--text-muted) leading-relaxed">{tool.description}</p>
                <div className="mt-4">
                  <span className="inline-flex items-center font-semibold text-sm text-primary">
                    شروع کنید
                    <svg
                      className="me-2 h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M7 17l9.2-9.2M17 17V7H7"
                      />
                    </svg>
                  </span>
                </div>
              </Link>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon="🔍"
          title="ابزاری یافت نشد"
          description="دسته‌بندی دیگری را انتخاب کنید."
          action={{
            label: 'بازنشانی فیلترها',
            onClick: () => {
              setSelectedCategory('all');
            },
          }}
        />
      )}

      <section className="section-surface p-8">
        <h2 className="text-2xl font-black text-(--text-primary) text-center mb-8">
          چرا ابزارهای متنی ما؟
        </h2>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: '🚀',
              title: 'سریع و کارآمد',
              desc: 'پردازش فوری متن بدون نیاز به آپلود فایل',
            },
            {
              icon: '🔒',
              title: 'امن و محرمانه',
              desc: 'تمام پردازش‌ها در مرورگر شما انجام می‌شود',
            },
            { icon: '💎', title: 'رایگان و نامحدود', desc: 'بدون محدودیت در تعداد و حجم متن‌ها' },
          ].map((item) => (
            <Card key={item.title} className="text-center p-6">
              <div className="text-3xl mb-4">{item.icon}</div>
              <h3 className="text-lg font-bold text-(--text-primary) mb-2">{item.title}</h3>
              <p className="text-(--text-muted) text-sm">{item.desc}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
