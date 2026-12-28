import type { ContractClause, ContractTemplate } from './types';
import { reconcileSchedule } from './payment-schedule';
import { DISCLAIMER, DRAFT_WATERMARK } from './types';

function toPersianDigits(str: string): string {
  return str.replace(/\d/g, (d) => {
    const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return persian[Number(d)] ?? d;
  });
}

function formatDate(dateStr: string): string {
  if (!dateStr) {
    return '________';
  }
  return `${toPersianDigits(dateStr)} (${dateStr.includes('/') ? 'شمسی' : 'میلادی'})`;
}

export function resolvedClauseText(clause: ContractClause, inputs: Record<string, string>) {
  if (clause.id === 'default-obligations' && !inputs['subleasePermission']) {
    return `${clause.text} اجاره دادن ملک به غیر بدون اجازه کتبی موجر مجاز نیست.`;
  }
  if (clause.id === 'optional-guarantor') {
    const name = inputs['guarantorName']?.trim();
    const id = inputs['guarantorNationalId']?.trim();
    return name && id ? `نام ضامن: ${name} — کد ملی ضامن: ${toPersianDigits(id)}` : clause.text;
  }
  const detail = clause.detail && inputs[clause.detail.id]?.trim();
  if (!detail) {
    return clause.text;
  }
  const value = toPersianDigits(detail);
  if (clause.id === 'optional-parking') {
    return `پارکینگ شماره ${value} در اختیار مستأجر قرار می‌گیرد.`;
  }
  if (clause.id === 'optional-storage') {
    return `انباری به مساحت ${value} متر مربع در اختیار مستأجر قرار می‌گیرد.`;
  }
  if (clause.id === 'construction-warranty') {
    return `پیمانکار خدمات ارائه‌شده را به مدت ${value} ماه تضمین می‌کند.`;
  }
  return clause.text;
}

function groupInputs(inputs: Record<string, string>): Record<string, Record<string, string>> {
  const groups: Record<string, Record<string, string>> = Object.create(null);
  for (const [key, value] of Object.entries(inputs)) {
    const parts = key.split('.');
    if (parts.length === 2) {
      const group = parts[0] as string;
      const field = parts[1] as string;
      const values = (groups[group] ??= Object.create(null) as Record<string, string>);
      values[field] = value;
    } else {
      const values = (groups['_root'] ??= Object.create(null) as Record<string, string>);
      values[key] = value;
    }
  }
  return groups;
}

export function renderRentalLease(
  template: ContractTemplate,
  inputs: Record<string, string>,
  selectedClauses: string[],
  includeWatermark: boolean,
): string {
  const g = groupInputs(inputs);
  const landlord = g['landlord'] ?? {};
  const tenant = g['tenant'] ?? {};
  const property = g['property'] ?? {};

  const lines: string[] = [];

  lines.push('═══════════════════════════════════════════════');
  if (includeWatermark) {
    lines.push(`⚠ ${DRAFT_WATERMARK}`);
    lines.push('');
  }
  lines.push('    قرارداد اجاره مسکونی');
  lines.push('═══════════════════════════════════════════════');
  lines.push('');
  lines.push(`تاریخ تنظیم: ${formatDate(inputs['signingDate'] ?? '')}`);
  lines.push('');

  lines.push('───────────────────────────────────────────────');
  lines.push('مشخصات طرفین قرارداد');
  lines.push('───────────────────────────────────────────────');
  lines.push('');
  lines.push('موجر (مالک):');
  lines.push(`  نام: ${landlord['name'] ?? '________'}`);
  lines.push(`  کد ملی: ${toPersianDigits(landlord['nationalId'] ?? '________')}`);
  lines.push(`  تلفن: ${toPersianDigits(landlord['phone'] ?? '________')}`);
  lines.push(`  آدرس: ${landlord['address'] ?? '________'}`);
  lines.push('');
  lines.push('مستأجر:');
  lines.push(`  نام: ${tenant['name'] ?? '________'}`);
  lines.push(`  کد ملی: ${toPersianDigits(tenant['nationalId'] ?? '________')}`);
  lines.push(`  تلفن: ${toPersianDigits(tenant['phone'] ?? '________')}`);
  lines.push(`  آدرس: ${tenant['address'] ?? '________'}`);
  lines.push('');

  lines.push('───────────────────────────────────────────────');
  lines.push('مشخصات ملک مورد اجاره');
  lines.push('───────────────────────────────────────────────');
  lines.push(`  آدرس: ${property['address'] ?? '________'}`);
  lines.push(`  کد پستی: ${toPersianDigits(property['postalCode'] ?? '________')}`);
  lines.push(`  متراژ: ${toPersianDigits(property['area'] ?? '________')} متر مربع`);
  if (property['floor']) {
    lines.push(`  طبقه: ${toPersianDigits(property['floor'])}`);
  }
  if (property['unit']) {
    lines.push(`  واحد: ${toPersianDigits(property['unit'])}`);
  }
  lines.push(`  نوع سند: ${property['deedType'] ?? '________'}`);
  if (property['utilities']) {
    lines.push(`  انشعابات: ${property['utilities']}`);
  }
  if (property['fixtures']) {
    lines.push(`  لوازم: ${property['fixtures']}`);
  }
  lines.push('');

  lines.push('───────────────────────────────────────────────');
  lines.push('مدت و شرایط مالی');
  lines.push('───────────────────────────────────────────────');
  lines.push(`  تاریخ شروع اجاره: ${formatDate(inputs['startDate'] ?? '')}`);
  lines.push(`  تاریخ پایان اجاره: ${formatDate(inputs['endDate'] ?? '')}`);
  lines.push(`  تاریخ تحویل ملک: ${formatDate(inputs['deliveryDate'] ?? '')}`);
  lines.push(`  مبلغ ودیعه: ${toPersianDigits(inputs['depositAmount'] ?? '________')} تومان`);
  lines.push(`  اجاره ماهانه: ${toPersianDigits(inputs['monthlyRent'] ?? '________')} تومان`);
  lines.push(`  روز پرداخت: ${inputs['paymentDay'] ?? '________'}`);
  lines.push(`  روش پرداخت: ${inputs['paymentMethod'] ?? '________'}`);
  lines.push('');

  if (
    [
      'utilityCosts',
      'municipalCharges',
      'taxFees',
      'subleasePermission',
      'latePaymentPenalty',
      'lateVacatePenalty',
    ].some((field) => inputs[field]?.trim())
  ) {
    lines.push('───────────────────────────────────────────────');
    lines.push('تعهدات و شرایط');
    lines.push('───────────────────────────────────────────────');
    if (inputs['utilityCosts']) {
      lines.push(`  هزینه انشعابات: ${inputs['utilityCosts']}`);
    }
    if (inputs['municipalCharges']) {
      lines.push(`  عوارض شهرداری: ${inputs['municipalCharges']}`);
    }
    if (inputs['taxFees']) {
      lines.push(`  مالیات و عوارض: ${inputs['taxFees']}`);
    }
    if (inputs['subleasePermission']) {
      lines.push(`  اجاره مجدد: ${inputs['subleasePermission']}`);
    }
    if (inputs['latePaymentPenalty']) {
      lines.push(`  جریمه تأخیر پرداخت: ${inputs['latePaymentPenalty']}`);
    }
    if (inputs['lateVacatePenalty']) {
      lines.push(`  جریمه تأخیر تخلیه: ${inputs['lateVacatePenalty']}`);
    }
    lines.push('');
  }

  lines.push('───────────────────────────────────────────────');
  lines.push('بندهای قرارداد');
  lines.push('───────────────────────────────────────────────');
  lines.push('');

  const allClauses = [...template.clauses, ...template.optionalClauses];
  let clauseNum = 1;
  for (const clause of allClauses) {
    if (selectedClauses.includes(clause.id)) {
      lines.push(`ماده ${toPersianDigits(String(clauseNum))} - ${clause.title}:`);
      lines.push(resolvedClauseText(clause, inputs));
      lines.push('');
      clauseNum++;
    }
  }

  if (['witness1', 'witness2'].some((field) => inputs[field]?.trim())) {
    lines.push('───────────────────────────────────────────────');
    lines.push('شاهدان');
    lines.push('───────────────────────────────────────────────');
    if (inputs['witness1']) {
      lines.push(`  شاهد اول: ${inputs['witness1']}`);
    }
    if (inputs['witness2']) {
      lines.push(`  شاهد دوم: ${inputs['witness2']}`);
    }
    lines.push('');
  }

  lines.push('───────────────────────────────────────────────');
  lines.push('امضاها');
  lines.push('───────────────────────────────────────────────');
  lines.push('');
  lines.push('امضای موجر: _______________     تاریخ: __________');
  lines.push('امضای مستأجر: _______________     تاریخ: __________');
  lines.push('');

  lines.push('═══════════════════════════════════════════════');
  lines.push(DISCLAIMER);
  lines.push('═══════════════════════════════════════════════');

  return lines.join('\n');
}

export function renderConstructionContractor(
  template: ContractTemplate,
  inputs: Record<string, string>,
  selectedClauses: string[],
  includeWatermark: boolean,
): string {
  const g = groupInputs(inputs);

  const lines: string[] = [];
  lines.push('═══════════════════════════════════════════════');
  if (includeWatermark) {
    lines.push(`⚠ ${DRAFT_WATERMARK}`);
    lines.push('');
  }
  lines.push('    قرارداد پیمانکاری / معماری ساختمان');
  lines.push('═══════════════════════════════════════════════');
  lines.push('');
  lines.push(`تاریخ تنظیم: ${formatDate(inputs['signingDate'] ?? '')}`);
  lines.push('');

  lines.push('───────────────────────────────────────────────');
  lines.push('مشخصات طرفین قرارداد');
  lines.push('───────────────────────────────────────────────');
  lines.push('');
  lines.push('کارفرما:');
  const client = g['client'] ?? {};
  lines.push(`  نام: ${client['name'] ?? '________'}`);
  lines.push(`  کد ملی کارفرما یا نماینده: ${toPersianDigits(client['nationalId'] ?? '________')}`);
  if (client['registrationNo']) {
    lines.push(`  شماره ثبت: ${toPersianDigits(client['registrationNo'])}`);
  }
  lines.push(`  تلفن: ${toPersianDigits(client['phone'] ?? '________')}`);
  lines.push(`  آدرس: ${client['address'] ?? '________'}`);
  lines.push('');
  lines.push('پیمانکار / معمار:');
  const contractor = g['contractor'] ?? {};
  lines.push(`  نام: ${contractor['name'] ?? '________'}`);
  lines.push(
    `  کد ملی پیمانکار یا نماینده: ${toPersianDigits(contractor['nationalId'] ?? '________')}`,
  );
  if (contractor['registrationNo']) {
    lines.push(`  شماره ثبت: ${toPersianDigits(contractor['registrationNo'])}`);
  }
  lines.push(`  تلفن: ${toPersianDigits(contractor['phone'] ?? '________')}`);
  lines.push(`  آدرس: ${contractor['address'] ?? '________'}`);
  lines.push('');

  lines.push('───────────────────────────────────────────────');
  lines.push('موضوع قرارداد');
  lines.push('───────────────────────────────────────────────');
  lines.push(`  عنوان پروژه: ${inputs['projectTitle'] ?? '________'}`);
  lines.push(`  آدرس پروژه: ${inputs['projectAddress'] ?? '________'}`);
  lines.push(`  شرح خدمات: ${inputs['scopeOfWork'] ?? '________'}`);
  lines.push(`  تحویل‌ها: ${inputs['deliverables'] ?? '________'}`);
  if (inputs['milestones']) {
    lines.push(`  مراحل کار: ${inputs['milestones']}`);
  }
  lines.push('');

  lines.push('───────────────────────────────────────────────');
  lines.push('تاریخ‌ها و مبالغ');
  lines.push('───────────────────────────────────────────────');
  lines.push(`  تاریخ شروع: ${formatDate(inputs['startDate'] ?? '')}`);
  lines.push(`  تاریخ پایان: ${formatDate(inputs['endDate'] ?? '')}`);
  lines.push(`  مبلغ قرارداد: ${toPersianDigits(inputs['contractAmount'] ?? '________')} تومان`);
  const schedule = reconcileSchedule(inputs);
  lines.push('  ساختار پرداخت:');
  if (schedule.error) {
    lines.push(`  پیش‌نویس ناقص — ${schedule.error}`);
  } else {
    lines.push(...schedule.lines.map((line) => `  ${line}`));
  }
  lines.push('');

  const obligationFields = [
    'delayPenalty',
    'changeOrderRule',
    'confidentiality',
    'ipOwnership',
    'permitResponsibility',
    'insurance',
    'handoverConditions',
    'terminationConditions',
    'disputeResolution',
  ];
  const hasObligations = obligationFields.some((f) => inputs[f]);
  if (hasObligations) {
    lines.push('───────────────────────────────────────────────');
    lines.push('تعهدات و شرایط');
    lines.push('───────────────────────────────────────────────');
    const labels: Record<string, string> = {
      delayPenalty: 'جریمه تأخیر',
      changeOrderRule: 'تغییرات و الحاقیه',
      confidentiality: 'محرمانگی',
      ipOwnership: 'مالکیت نقشه‌ها',
      permitResponsibility: 'مسئولیت مجوزها',
      insurance: 'بیمه و مسئولیت',
      handoverConditions: 'شرایط تحویل نهایی',
      terminationConditions: 'شرایط فسخ',
      disputeResolution: 'حل اختلاف',
    };
    for (const f of obligationFields) {
      if (inputs[f]) {
        lines.push(`  ${labels[f]}: ${inputs[f]}`);
      }
    }
    lines.push('');
  }

  lines.push('───────────────────────────────────────────────');
  lines.push('بندهای قرارداد');
  lines.push('───────────────────────────────────────────────');
  lines.push('');

  let clauseNum = 1;
  for (const clause of [...template.clauses, ...template.optionalClauses]) {
    if (selectedClauses.includes(clause.id)) {
      lines.push(`ماده ${toPersianDigits(String(clauseNum))} - ${clause.title}:`);
      lines.push(resolvedClauseText(clause, inputs));
      lines.push('');
      clauseNum++;
    }
  }

  if (['witness1', 'witness2'].some((field) => inputs[field]?.trim())) {
    lines.push('───────────────────────────────────────────────');
    lines.push('شاهدان');
    lines.push('───────────────────────────────────────────────');
    if (inputs['witness1']) {
      lines.push(`  شاهد اول: ${inputs['witness1']}`);
    }
    if (inputs['witness2']) {
      lines.push(`  شاهد دوم: ${inputs['witness2']}`);
    }
    lines.push('');
  }

  lines.push('───────────────────────────────────────────────');
  lines.push('امضاها');
  lines.push('───────────────────────────────────────────────');
  lines.push('');
  lines.push('امضای کارفرما: _______________     تاریخ: __________');
  lines.push('امضای پیمانکار: _______________     تاریخ: __________');
  lines.push('');

  lines.push('═══════════════════════════════════════════════');
  lines.push(DISCLAIMER);
  lines.push('═══════════════════════════════════════════════');

  return lines.join('\n');
}

export function renderContract(
  templateId: string,
  template: ContractTemplate,
  inputs: Record<string, string>,
  selectedClauses: string[],
  includeWatermark: boolean,
): string {
  switch (templateId) {
    case 'rental-lease':
      return renderRentalLease(template, inputs, selectedClauses, includeWatermark);
    case 'construction-contractor':
      return renderConstructionContractor(template, inputs, selectedClauses, includeWatermark);
    default:
      return 'قالب پشتیبانی نمی‌شود.';
  }
}

export async function hashText(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
