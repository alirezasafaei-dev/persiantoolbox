import AnalyticsPreferences from '@/components/ui/AnalyticsPreferences';
import { Card } from '@/components/ui';
import { IconShield, IconHeart, IconZap } from '@/shared/ui/icons';
import { isGa4Enabled } from '@/lib/analytics/ga4Config';

const principles = [
  {
    title: 'ابزارهای محلی',
    description:
      'ابزارهای پردازش فایل در مرورگر اجرا می‌شوند؛ چت هوش مصنوعی از سرویس ابری استفاده می‌کند.',
    tone: 'bg-[rgb(var(--color-success-rgb)/0.12)] text-success',
    icon: IconShield,
  },
  {
    title: 'شفافیت کامل',
    description: 'هر داده‌ای که ثبت شود به زبان ساده توضیح داده می‌شود.',
    tone: 'bg-[rgb(var(--color-primary-rgb)/0.12)] text-primary',
    icon: IconHeart,
  },
  {
    title: 'رضایت کاربر',
    description: 'هرگونه نمایش تبلیغات فقط با رضایت صریح کاربر انجام می‌شود.',
    tone: 'bg-[rgb(var(--color-info-rgb)/0.12)] text-info',
    icon: IconZap,
  },
];

const sections = [
  {
    title: 'چت هوش مصنوعی (پس از فعال‌سازی)',
    items: [
      'برای ساخت پاسخ، پیام فعلی و بخش محدودی از گفت‌وگوی پیشین، از سرور ایران به Cloudflare Workers AI فرستاده می‌شود.',
      'متن مکالمه در پایگاه داده سایت به‌عنوان تاریخچه دائمی نگهداری نمی‌شود؛ متن گفت‌وگو در حافظه مرورگر تا پایان همان نشست باقی می‌ماند.',
      'برای کنترل سهمیه رایگان از کوکی ناشناس امضاشده و شمارنده مصرف استفاده می‌شود، بدون ذخیره‌سازی محتوای پیام در شمارنده.',
      'ارسال اطلاعات بانکی، رمز عبور، اسناد خصوصی یا داده‌های محرمانه به هوش مصنوعی توصیه نمی‌شود؛ ارائه‌دهنده ابری سیاست پردازش داده مستقل دارد.',
    ],
  },
  {
    title: 'چه داده‌هایی جمع‌آوری می‌شود؟',
    items: [
      'ابزارها در حالت پیش‌فرض بدون ثبت‌نام و بدون حساب کاربری قابل استفاده هستند.',
      'در صورت ثبت‌نام اختیاری، ایمیل و رمز عبور هش‌شده ذخیره می‌شود.',
      'محتوای ابزارهای پردازش محلی مانند PDF و تصویر به سرور ارسال نمی‌شود؛ چت AI استثناست و پیام را به ارائه‌دهنده ابری منتقل می‌کند.',
      'در تصویرساز آنلاین، توضیح تصویر فقط با رضایت شما به FlatAI ارسال می‌شود؛ اطلاعات شخصی یا حساس وارد نکنید.',
      'در صورت رضایت تبلیغاتی، فقط سیگنال‌های حداقلی مرتبط با نمایش تبلیغ ثبت می‌شود.',
    ],
  },
  {
    title: 'چه داده‌هایی جمع‌آوری نمی‌شود؟',
    items: [
      'محتوای فایل‌ها در ابزارهای محلی، مانند پردازش PDF و تصاویر.',
      'اطلاعات شخصی غیر از ایمیل اختیاری.',
      'تاریخچه مرور کاربر در سایت‌های دیگر.',
      'اطلاعات حساس پرداخت (پرداخت از طریق درگاه امن زرین‌پال انجام می‌شود و اطلاعات کارت ذخیره نمی‌شود).',
    ],
  },
  {
    title: 'اشتراک‌گذاری با طرف‌های ثالث',
    items: [
      'بدون رضایت صریح، هیچ داده‌ای برای نمایش تبلیغ ارسال نمی‌شود.',
      'داده‌های کاربران فروخته نمی‌شوند؛ متن چت AI برای دریافت پاسخ با ارائه‌دهنده پردازش ابری به اشتراک گذاشته می‌شود.',
    ],
  },
  {
    title: 'نگهداری و حذف داده‌ها',
    items: [
      'فایل‌های ابزارهای محلی در مرورگر می‌مانند. متن چت AI به‌عنوان تاریخچه دائمی در دیتابیس سایت ذخیره نمی‌شود، اما برای پاسخ‌گویی به ارائه‌دهنده ابری ارسال می‌شود.',
      'در تصویرساز آنلاین، توضیح و تصویر در ذخیره‌ساز ما رمزگذاری می‌شوند. دسترسی به درخواست ناتمام ۳۰ دقیقه پس از ثبت و به تصویر آماده ۳۰ دقیقه پس از آماده‌شدن منقضی می‌شود. شناسه‌های سهمیه به شکل هش کلیددار پس از دو روز مشمول پاک‌سازی می‌شوند.',
      'حذف فیزیکی داده‌های منقضی‌شده به‌صورت خودکار و غیرهم‌زمان انجام می‌شود؛ اگر سرویس پاک‌سازی دچار اختلال شود، این حذف ممکن است با تأخیر انجام شود.',
      'نسخه‌های پشتیبان رمزگذاری‌شده چرخه نگهداری جداگانه دارند؛ برای حذف فیزیکی آن‌ها زمان حداکثری تضمین نمی‌کنیم.',
      'پردازش در FlatAI تابع سیاست حریم خصوصی همان سرویس است؛ زمان نگهداری آن سرویس را کنترل نمی‌کنیم.',
      'در صورت ثبت رخدادهای حداقلی تبلیغاتی، داده‌ها بدون محتوای فایل نگهداری می‌شوند.',
      'سرویس ابری ممکن است مطابق سیاست حریم خصوصی خودش داده‌های ارسالی را پردازش و نگهداری کند؛ از ارسال اطلاعات محرمانه خودداری کنید.',
    ],
  },
  {
    title: 'حقوق کاربران',
    items: [
      'حق استفاده از ابزارها بدون ایجاد حساب کاربری.',
      'حق لغو رضایت تبلیغاتی در هر زمان.',
      'حق درخواست توقف پردازش داده‌های تحلیلی حداقلی.',
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="space-y-10">
      <Card className="p-6">
        <AnalyticsPreferences />
      </Card>
      {isGa4Enabled() && (
        <Card className="p-6 space-y-3">
          <h2 className="text-lg font-black text-(--text-primary)">آمار اختیاری بازدید</h2>
          <p className="text-sm text-(--text-muted) leading-7">
            فقط پس از رضایت شما، Google Analytics برای سنجش بازدید صفحات عمومی بارگذاری می‌شود و
            ممکن است از کوکی و اطلاعات فنی مرورگر استفاده کند. نشانی صفحه بدون پارامترهای جست‌وجو و
            نشانی سایت ارجاع‌دهنده بدون مسیر و پارامتر ارسال می‌شود. متن ورودی ابزارها، اسناد و
            نتیجه پرداخت به این سرویس ارسال نمی‌شوند. قابلیت‌های تبلیغاتی این اتصال غیرفعال‌اند. با
            رد رضایت، این اتصال بارگذاری نمی‌شود.
          </p>
        </Card>
      )}
      <section className="section-surface p-6 md:p-8">
        <div className="flex flex-col gap-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-(--border-light) bg-(--surface-1) px-4 py-2 text-xs font-semibold text-(--text-muted)">
            <span className="h-2 w-2 rounded-full bg-primary" />
            سیاست حریم خصوصی
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-(--text-primary)">
            حریم خصوصی و نحوه پردازش اطلاعات شما
          </h1>
          <p className="text-(--text-secondary) leading-7">
            ابزارهای فایل و محاسبات عمدتاً در مرورگر شما اجرا می‌شوند. چت هوش مصنوعی، در صورت
            فعال‌بودن، متن درخواست را برای تولید پاسخ به Cloudflare Workers AI منتقل می‌کند.
            تصویرساز آنلاین نیز در صورت فعال‌شدن، فقط پس از رضایت شما توضیح تصویر را برای پردازش به
            FlatAI ارسال می‌کند. از واردکردن اطلاعات محرمانه خودداری کنید.
          </p>
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        {principles.map((item) => (
          <Card key={item.title} className="p-5 md:p-6">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full ${item.tone}`}
              >
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-(--text-primary)">{item.title}</div>
                <div className="text-sm text-(--text-muted) leading-6">{item.description}</div>
              </div>
            </div>
          </Card>
        ))}
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        {sections.map((section) => (
          <Card key={section.title} className="p-5 md:p-6 space-y-3">
            <div className="text-lg font-black text-(--text-primary)">{section.title}</div>
            <ul className="space-y-2 text-sm text-(--text-muted)">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Card>
        ))}
      </section>
      <Card className="p-6 space-y-3">
        <div className="text-lg font-black text-(--text-primary)">امنیت و تغییرات</div>
        <p className="text-sm text-(--text-muted) leading-7">
          دسترسی‌ها مبتنی بر نقش است، ارتباطات با HTTPS انجام می‌شود و لاگ‌های امنیتی برای عملیات
          حساس ثبت می‌شوند. در صورت تغییر این سیاست، نسخه جدید اعلام خواهد شد.
        </p>
      </Card>
    </div>
  );
}
