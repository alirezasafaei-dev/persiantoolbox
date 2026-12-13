import Link from 'next/link';
import SiteShell from '@/components/ui/SiteShell';
import { aiFeatureEnabled } from '@/lib/ai/quota';
import { buildMetadata } from '@/lib/seo';

export const metadata = buildMetadata({
  title: 'کاتالوگ ابزارهای هوش مصنوعی | جعبه ابزار فارسی',
  description:
    'پلن‌های رایگان و محدودیت‌های ابزارهای گفت‌وگو، ویرایش عکس و ساخت ویدیو را از منابع رسمی مقایسه کنید.',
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
  {
    id: 'google-flow',
    name: 'Google Flow',
    category: 'ساخت ویدیو و تصویر',
    description: 'برای ساخت کلیپ و تصویر از دستور متنی استفاده کنید.',
    plan: 'در مناطق پشتیبانی‌شده، کاربران بالای ۱۸ سال با حساب گوگل بدون اشتراک ۵۰ اعتبار روزانه دارند. ساخت ویدیو در ساعات شلوغ ممکن است محدود شود.',
    url: 'https://flow.google.com/',
    source: 'https://support.google.com/flow/answer/16526234?hl=en',
    regionalAvailability: {
      text: 'ایران در فهرست رسمی مناطق پشتیبانی‌شده نیست.',
      source: 'https://support.google.com/flow/answer/16353544?hl=en',
    },
  },
  {
    id: 'ai-hub',
    name: 'AI Hub',
    category: 'مدیریت دستیارهای هوشمند',
    description: 'دستیارهای وب را در تب‌های یک برنامهٔ اندرویدی باز و مدیریت کنید.',
    plan: 'خود برنامه متن‌باز و رایگان است و اندروید ۸ یا جدیدتر می‌خواهد. ورود، سهمیه، هزینه و دسترسی منطقه‌ای را هر دستیار تعیین می‌کند.',
    url: 'https://f-droid.org/packages/com.foss.aihub/',
    source: 'https://github.com/SilentCoderHere/aihub',
  },
  {
    id: 'picsart',
    name: 'Picsart',
    category: 'ویرایش تصویر',
    description:
      'عکس را برش بزنید و برای طرح و کاور از فیلتر، متن و دارایی‌های رایگان استفاده کنید.',
    plan: 'ویرایش پایه رایگان است. استفاده از دارایی یا ابزار پولی ممکن است هنگام ذخیره اشتراک بخواهد. نیاز به حساب برای همهٔ خروجی‌ها و نیاز به کارت در این بررسی تأیید نشد.',
    url: 'https://picsart.com/photo-editor/',
    source:
      'https://support.picsart.com/hc/en-us/articles/40286202600861-Picsart-asks-for-Pro-when-I-export',
    reviewedOn: '2026-12-13',
  },
  {
    id: 'photo-lab',
    name: 'Photo Lab',
    category: 'ویرایش تصویر',
    description: 'در برنامهٔ اندروید روی عکس پرتره افکت هنری و قالب تصویری اعمال کنید.',
    plan: 'بخشی از افکت‌ها رایگان است و بعضی افکت‌های هوش مصنوعی اشتراک می‌خواهند. برنامه تبلیغ و خرید درون‌برنامه‌ای دارد. سقف مصرف و نیاز به حساب یا کارت در این بررسی تأیید نشد.',
    url: 'https://play.google.com/store/apps/details?id=vsin.t16_funny_photo',
    source: 'https://play.google.com/store/apps/details?gl=IN&id=vsin.t16_funny_photo',
    reviewedOn: '2026-12-13',
  },
  {
    id: '1xai',
    name: '1xAi',
    category: 'دستیار هوشمند',
    description: 'برای پرسش کوتاه یا تهیهٔ پیش‌نویس به فارسی، از چت وب 1xAi استفاده کنید.',
    plan: 'صفحهٔ رسمی برای چت مهمان ۳ پیام رایگان در روز اعلام می‌کند. پلن حساب‌دار هر ۳۰ روز ۱۰۰ هزار تومان اعتبار چت با سقف هفتگی ۳۰ هزار تومان دارد و به ایمیل، شمارهٔ همراه و کد ملی نیاز دارد. برای این پلن کارت بانکی لازم نیست.',
    url: 'https://1xai.ir/',
    source: 'https://1xai.ir/chat-bedoone-sabtenam',
    reviewedOn: '2026-12-13',
  },
  {
    id: 'dreamina',
    name: 'Dreamina',
    category: 'ساخت ویدیو و تصویر',
    description:
      'با متن و تصویر مرجع، کلیپ کوتاه بسازید و حرکت سوژه و دوربین را در دستور مشخص کنید.',
    plan: 'Dreamina برای آزمایش Seedance 2.5 اعتبار روزانه معرفی کرده است. ورود لازم است و فعال بودن مدل و اعتبار به حساب و منطقه بستگی دارد. سقف قطعی و نیاز به کارت برای این دسترسی در منابع بررسی‌شده مشخص نیست.',
    url: 'https://dreamina.capcut.com/',
    source: 'https://dreamina.capcut.com/seedance/seedance-2-5',
    reviewedOn: '2026-12-13',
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
            کاربرد هر ابزار و شرایط استفادهٔ رایگان را ببینید. وضعیت دسترسی از ایران کنار هر ابزار
            در صورت وجود منبع رسمی آمده است.
          </p>
        </header>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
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
              {'regionalAvailability' in tool ? (
                <p className="text-sm leading-7 text-(--text-secondary)">
                  {tool.regionalAvailability.text}{' '}
                  <a className="text-primary underline" href={tool.regionalAvailability.source}>
                    مناطق پشتیبانی‌شده
                  </a>
                </p>
              ) : null}
              <div className="flex flex-wrap gap-4 text-sm">
                <a className="text-primary underline" href={tool.url}>
                  ورود به <bdi>{tool.name}</bdi>
                </a>
                <a className="text-primary underline" href={tool.source}>
                  منبع رسمی <bdi>{tool.name}</bdi>
                </a>
              </div>
              <p className="text-sm text-(--text-muted)">
                تاریخ بررسی منبع{' '}
                {'reviewedOn' in tool ? (
                  <time dateTime={tool.reviewedOn}>۱۳ دسامبر ۲۰۲۶</time>
                ) : (
                  <time dateTime="2026-12-12">۱۲ دسامبر ۲۰۲۶</time>
                )}
              </p>
            </article>
          ))}
        </div>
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
