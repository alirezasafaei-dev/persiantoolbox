import type { VehicleData } from './types';

export interface VehicleClause {
  id: string;
  title: string;
  text: string;
  defaultEnabled: boolean;
}

export const STANDARD_CLAUSES: VehicleClause[] = [
  {
    id: 'transfer-ownership',
    title: 'انتقال مالکیت',
    text: 'فروشنده متعهد است خودرو مورد معامله را به همراه تمام مدارک و اسناد مربوطه (سند، کارت خودرو، بیمه‌نامه، معاینه فنی) به خریدار تحویل دهد. مالکیت خودرو از لحظه امضا و تحویل به خریدار منتقل می‌شود.',
    defaultEnabled: true,
  },
  {
    id: 'vehicle-condition',
    title: 'وضعیت خودرو',
    text: 'فروشنده تأیید می‌کند که خودرو فاقد تعهدات مالی، وثیقه، توقیف یا هرگونه بار حقوقی است. خریدار خودرو را از نظر فنی و ظاهری بازدید و تأیید کرده است.',
    defaultEnabled: true,
  },
  {
    id: 'payment-terms',
    title: 'شرایط پرداخت',
    text: 'خریدار متعهد است مبلغ توافق‌شده را طبق شرایط ذکرشده در این قرارداد به فروشنده پرداخت نماید.',
    defaultEnabled: true,
  },
  {
    id: 'documents-delivery',
    title: 'تحویل مدارک',
    text: 'فروشنده متعهد است مدارک زیر را همزمان با تحویل خودرو به خریدار تحویل دهد: سند خودرو، کارت خودرو، بیمه‌نامه شخص ثالث، برگ معاینه فنی، و کلیدهای خودرو.',
    defaultEnabled: true,
  },
  {
    id: 'termination',
    title: 'فسخ قرارداد',
    text: 'در صورت عدم پرداخت مبلغ در موعد مقرر یا عدم تحویل خودرو، هر یک از طرفین حق فسخ قرارداد را دارد.',
    defaultEnabled: true,
  },
];

export function vehicleClauses(data: VehicleData, paid: number) {
  return STANDARD_CLAUSES.flatMap((clause) => {
    if (clause.id === 'payment-terms' && data.paymentDate.trim()) {
      return [
        {
          ...clause,
          text: `${clause.text} در صورت تأخیر در پرداخت، فروشنده حق فسخ قرارداد را دارد.`,
        },
      ];
    }
    if (clause.id === 'termination') {
      const terms = [];
      if (data.paymentDate.trim() && data.deliveryDate.trim()) {
        terms.push(clause.text);
      }
      if (paid > 0) {
        terms.push('در صورت فسخ توسط خریدار، پیش‌پرداخت عودت داده می‌شود.');
      }
      return terms.length ? [{ ...clause, text: terms.join(' ') }] : [];
    }
    return [clause];
  });
}

export const PREMIUM_CLAUSES: VehicleClause[] = [
  {
    id: 'warranty',
    title: 'گارانتی',
    text: 'فروشنده خودرو را به مدت ۳۰ روز پس از تحویل از نظر عیوب پنهان گارانتی می‌کند. در صورت وجود عیب پنهان که در زمان معامله اعلام نشده، فروشنده مسئول رفع آن یا استرداد بخشی از مبلغ است.',
    defaultEnabled: false,
  },
  {
    id: 'dispute-resolution',
    title: 'حل اختلاف',
    text: 'در صورت بروز اختلاف، طرفین ابتدا سعی در حل اختلاف از طریق مذاکره خواهند داشت. در صورت عدم توافق، موضوع به مراجع قضایی صالح ارجاع خواهد شد.',
    defaultEnabled: false,
  },
  {
    id: 'late-delivery',
    title: 'تأخیر در تحویل',
    text: 'در صورت تأخیر فروشنده در تحویل خودرو بیش از ۷ روز از تاریخ مقرر، خریدار حق فسخ قرارداد و دریافت خسارت را دارد.',
    defaultEnabled: false,
  },
  {
    id: 'insurance-transfer',
    title: 'انتقال بیمه',
    text: 'بیمه شخص ثالث خودرو تا پایان اعتبار به خریدار منتقل می‌شود. فروشنده موظف است بیمه‌نامه معتبر را همزمان با تحویل خودرو تحویل دهد.',
    defaultEnabled: false,
  },
  {
    id: 'tax-clearance',
    title: 'تسویه مالیاتی',
    text: 'فروشنده متعهد است تمام تعهدات مالیاتی و عوارض متعلق به خودرو تا تاریخ فروش را تسویه نماید. پس از امضا، مسئولیت مالیاتی بر عهده خریدار خواهد بود.',
    defaultEnabled: false,
  },
];
