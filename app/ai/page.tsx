import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { aiFeatureEnabled } from '@/lib/ai/quota';
import { buildMetadata } from '@/lib/seo';

export const metadata = buildMetadata({
  title: 'کاتالوگ ابزارهای هوش مصنوعی | جعبه ابزار فارسی',
  description:
    'پلن‌های رایگان و محدودیت‌های Qwen، Mistral Vibe و CapCut را مقایسه کنید و به ابزار و مستندات رسمی برسید.',
  path: '/ai',
});

const tools = [
  {
    id: 'qwen',
    name: 'Qwen',
    category: 'دستیار هوشمند',
    description: 'برای گفت‌وگو، پیش‌نویس متن و جست‌وجوی وب از دستیار Qwen استفاده کنید.',
    plan: 'رابط وب رایگان اعلام شده است. سقف مصرف، شرایط حساب و نیاز به کارت در منبع بررسی‌شده مشخص نیست.',
    url: 'https://chat.qwen.ai/',
    source: 'https://qwen.ai/qwenchat',
  },
  {
    id: 'mistral-vibe',
    name: 'Mistral Vibe',
    category: 'دستیار هوشمند',
    description: 'برای گفت‌وگو، جست‌وجو و تهیهٔ پیش‌نویس از دستیار میسترال استفاده کنید.',
    plan: 'پلن رایگان محدود با حساب شخصی و بدون کارت بانکی. API شرایط و قیمت جداگانه دارد.',
    url: 'https://chat.mistral.ai/',
    source: 'https://docs.mistral.ai/resources/glossary',
  },
  {
    id: 'capcut',
    name: 'CapCut',
    category: 'ویرایش ویدیو',
    description: 'کلیپ‌ها را برش بزنید و برای ویدیوهای کوتاه متن، جلوه و گذار اضافه کنید.',
    plan: 'تدوین پایه در پلن رایگان است. خروجی بعضی قابلیت‌های هوش مصنوعی به Pro نیاز دارد. شرایط حساب و کارت تأیید نشده است.',
    url: 'https://www.capcut.com/',
    source: 'https://www.capcut.com/pricing',
  },
] as const;

export default function AiHubPage() {
  return (
    <SiteShell containerClassName="py-10 sm:py-16">
      <div dir="rtl" className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-black leading-relaxed text-(--text-primary) sm:text-5xl">
            کاتالوگ ابزارهای هوش مصنوعی
          </h1>
          <p className="text-sm leading-8 text-(--text-secondary)">
            کاربرد هر ابزار و امکانات پلن رایگان آن را ببینید. دسترسی از ایران برای این سه ابزار
            بررسی عملی نشده است.
          </p>
        </header>
        <div className="grid gap-5 md:grid-cols-3">
          {tools.map((tool) => (
            <article
              key={tool.id}
              id={tool.id}
              className="space-y-3 rounded-2xl border border-(--border-light) bg-(--surface-1) p-5"
            >
              <p className="text-sm font-bold text-primary">{tool.category}</p>
              <h2 className="text-xl font-black text-(--text-primary)">
                <bdi>{tool.name}</bdi>
              </h2>
              <p className="text-sm leading-7 text-(--text-secondary)">{tool.description}</p>
              <p className="text-sm leading-7 text-(--text-secondary)">{tool.plan}</p>
              <div className="flex flex-wrap gap-4 text-sm">
                <a className="text-primary underline" href={tool.url}>
                  ورود به <bdi>{tool.name}</bdi>
                </a>
                <a className="text-primary underline" href={tool.source}>
                  منبع رسمی <bdi>{tool.name}</bdi>
                </a>
              </div>
            </article>
          ))}
        </div>
        <p className="text-sm text-(--text-muted)">
          آخرین بررسی منابع رسمی <time dateTime="2026-12-12">۱۲ دسامبر ۲۰۲۶</time>
        </p>
        <nav aria-label="منابع مرتبط با هوش مصنوعی" className="flex flex-wrap gap-4">
          <Link className="text-primary underline" href="/blog/api-key-security">
            راهنمای حفاظت از کلید API
          </Link>
          <Link className="text-primary underline" href="/developers/api">
            کاتالوگ API جعبه ابزار فارسی
          </Link>
          {aiFeatureEnabled() && (
            <Link className="text-primary underline" href="/ai/chat">
              گفت‌وگوی هوشمند جعبه ابزار فارسی
            </Link>
          )}
        </nav>
      </div>
    </SiteShell>
  );
}
