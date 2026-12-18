export default function IranMarket() {
  return (
    <section
      aria-label="قیمت‌های بازار ایران"
      className="space-y-3 rounded-xl border border-current/15 p-4 text-(--text-primary)"
    >
      <h2 className="text-xl font-bold">نرخ بازار ایران</h2>
      <p className="font-semibold">نرخ بازار فعلاً در دسترس نیست</p>
      <p className="text-sm leading-7 text-(--text-secondary)">
        برای بررسی مظنه به تومان، نوع معامله و زمان ثبت را در تابلوی بیرونی بررسی کنید.
      </p>
      <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
        <li>
          <a
            className="text-primary underline underline-offset-4"
            href="https://www.tgju.org/profile/price_dollar_rl"
            rel="noreferrer"
          >
            فروش اسکناس دلار بازار آزاد تهران · بررسی تابلوی دلار در TGJU
          </a>
        </li>
        <li>
          <a
            className="text-primary underline underline-offset-4"
            href="https://www.tgju.org/profile/geram18"
            rel="noreferrer"
          >
            هر گرم طلای ۱۸ عیار (۷۵۰) · تابلوی طلا در TGJU
          </a>
        </li>
      </ul>
      <details className="text-sm leading-7 text-(--text-secondary)">
        <summary className="cursor-pointer font-semibold">منبع و روش</summary>
        <p>
          پیوندها برای مراجعه به شبکهٔ اطلاع‌رسانی طلا و ارز (TGJU) هستند. قیمت فروش اسکناس و زمان
          ثبت هر مظنه را جداگانه بررسی کنید. نرخ مرجع ارز و برآورد جهانی طلا در محاسبهٔ نرخ داخلی
          استفاده نمی‌شوند.
        </p>
      </details>
    </section>
  );
}
