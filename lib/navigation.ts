/**
 * Single source of truth for all navigation routes.
 * Import from here instead of hardcoding route lists in components.
 */

export type NavRole = 'discover' | 'category' | 'tool' | 'learn' | 'trust' | 'account';

export interface NavItem {
  label: string;
  href: string;
  role: NavRole;
  icon?: string;
}

export const categoryNavItems: NavItem[] = [
  { label: 'ابزارهای PDF', href: '/pdf-tools', role: 'category', icon: 'pdf' },
  { label: 'ابزارهای تصویر', href: '/image-tools', role: 'category', icon: 'image' },
  {
    label: 'ابزارهای مالی',
    href: '/tools?category=finance-tools',
    role: 'category',
    icon: 'calculator',
  },
  { label: 'ابزارهای تاریخ', href: '/date-tools', role: 'category', icon: 'calendar' },
  { label: 'ابزارهای متنی', href: '/text-tools', role: 'category', icon: 'zap' },
  { label: 'ابزارهای اعتبارسنجی', href: '/validation-tools', role: 'category', icon: 'lock' },
  { label: 'ابزارهای قرارداد', href: '/contract-tools', role: 'category', icon: 'file' },
  { label: 'ابزارهای کسب‌وکار', href: '/business-tools', role: 'category', icon: 'briefcase' },
  { label: 'ابزارهای شغلی', href: '/career-tools', role: 'category', icon: 'briefcase' },
  { label: 'ابزارهای نگارش فارسی', href: '/writing-tools', role: 'category', icon: 'pencil' },
  { label: 'ابزارهای سئو', href: '/seo-tools', role: 'category', icon: 'search' },
];

export const mainNavItems: NavItem[] = [
  ...categoryNavItems,
  { label: 'موضوعات', href: '/topics', role: 'discover' },
  { label: 'جستجو', href: '/search', role: 'discover' },
  { label: 'بلاگ', href: '/blog', role: 'learn' },
  { label: 'راهنماها', href: '/guides', role: 'learn' },
  { label: 'نحوه کار', href: '/how-it-works', role: 'learn' },
  { label: 'حریم خصوصی', href: '/privacy', role: 'trust' },
  { label: 'قوانین', href: '/terms', role: 'trust' },
  { label: 'درباره ما', href: '/about', role: 'trust' },
  { label: 'پشتیبانی', href: '/support', role: 'trust' },
];

export interface NavDropdownGroup {
  label: string;
  items: NavItem[];
}

export interface NavDropdown {
  label: string;
  groups: NavDropdownGroup[];
}

export const flagshipProducts: NavItem[] = [
  { label: 'فاکتورساز و رسیدساز', href: '/business-tools/document-studio', role: 'tool' },
  { label: 'رزومه‌ساز حرفه‌ای', href: '/career-tools/resume-builder', role: 'tool' },
  { label: 'ویرایشگر فارسی', href: '/writing-tools/persian-writing-studio', role: 'tool' },
];

export const specialistNavItems: NavItem[] = [
  { label: 'توسعه‌دهندگان و API', href: '/developers', role: 'discover' },
  { label: 'داشبورد بازار', href: '/market', role: 'discover' },
];

export const utilityGroups: NavDropdownGroup[] = [
  {
    label: 'فایل و رسانه',
    items: [
      { label: 'PDF', href: '/pdf-tools', role: 'category' },
      { label: 'تصویر', href: '/image-tools', role: 'category' },
    ],
  },
  {
    label: 'محاسبه و داده',
    items: [
      { label: 'مالی', href: '/tools?category=finance-tools', role: 'category' },
      { label: 'تاریخ', href: '/date-tools', role: 'category' },
      { label: 'متنی', href: '/text-tools', role: 'category' },
      { label: 'اعتبارسنجی', href: '/validation-tools', role: 'category' },
    ],
  },
  {
    label: 'اسناد حرفه‌ای',
    items: [
      { label: 'قرارداد', href: '/contract-tools', role: 'category' },
      { label: 'کسب‌وکار', href: '/business-tools', role: 'category' },
      { label: 'شغلی', href: '/career-tools', role: 'category' },
      { label: 'نگارش فارسی', href: '/writing-tools', role: 'category' },
    ],
  },
  {
    label: 'رشد و سئو',
    items: [{ label: 'ابزارهای سئو', href: '/seo-tools', role: 'category' }],
  },
  {
    label: 'بخش‌های تخصصی',
    items: [...specialistNavItems, { label: 'ابزارهای هوش مصنوعی', href: '/ai', role: 'discover' }],
  },
];

export const utilityDropdown: NavDropdown = {
  label: 'ابزارهای رایگان',
  groups: utilityGroups,
};

export const flagshipDropdown: NavDropdown = {
  label: 'محصولات حرفه‌ای',
  groups: [
    {
      label: 'محصولات',
      items: flagshipProducts,
    },
  ],
};

export const footerCategoryLinks = categoryNavItems.map(({ label, href }) => ({ label, href }));

export const primaryNavLinks: NavItem[] = [
  { label: 'بلاگ', href: '/blog', role: 'learn' },
  { label: 'ارتقای حرفه‌ای', href: '/pricing', role: 'learn' },
];

export const footerPageLinks = [
  { label: 'ابزارهای هوش مصنوعی', href: '/ai' },
  { label: 'داشبورد بازار', href: '/market' },
  { label: 'همه ابزارها', href: '/topics' },
  { label: 'جستجوی ابزارها', href: '/search' },
  { label: 'قیمت‌گذاری', href: '/pricing' },
  { label: 'بلاگ', href: '/blog' },
  { label: 'راهنمای ابزارها', href: '/guides' },
  { label: 'نحوه کار', href: '/how-it-works' },
  { label: 'خدمات', href: '/services' },
  { label: 'توسعه‌دهندگان', href: '/developers' },
];

export const footerTrustLinks = [
  { label: 'تنظیمات کوکی‌ها', href: '/privacy#cookie-settings' },
  { label: 'حریم خصوصی', href: '/privacy' },
  { label: 'شفافیت فنی', href: '/trust' },
  { label: 'قوانین', href: '/terms' },
  { label: 'درباره ما', href: '/about' },
  { label: 'پشتیبانی', href: '/support' },
];

// Embedded action on the image hub, not a separate indexable page.
export const imageCompression = {
  title: 'فشرده‌سازی تصویر',
  description: 'اندازه و کیفیت را تنظیم کنید و حجم فایل‌ها را مقایسه کنید',
  anchor: '#compress',
  path: '/image-tools#compress',
};
