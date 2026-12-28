'use client';

import type { BusinessParty } from '@/lib/business-documents/types';
import { registrationLabel, economicLabel } from '@/lib/business-documents/details';
import Input from '@/shared/ui/Input';

type Props = {
  label: string;
  title?: string;
  party: BusinessParty;
  errors: Record<string, string>;
  onChange: (party: BusinessParty) => void;
};

export default function PartyForm({ label, title, party, errors, onChange }: Props) {
  const update = (field: keyof BusinessParty, value: string) => {
    onChange({ ...party, [field]: value });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-bold text-(--text-primary) border-b border-(--border-light) pb-2">
        {title ?? label}
      </h3>

      <div className="grid gap-4 md:grid-cols-2">
        <Input
          id={`${label}-name`}
          announceError
          error={errors[`${label}-name`]}
          label="نام *"
          value={party.name ?? ''}
          onChange={(e) => update('name', e.target.value)}
          placeholder="نام کامل"
        />
        <Input
          id={`${label}-nationalId`}
          announceError
          error={errors[`${label}-nationalId`]}
          label="کد ملی"
          value={party.nationalId ?? ''}
          onChange={(e) => update('nationalId', e.target.value)}
          placeholder="۱۰ رقم"
          inputMode="numeric"
        />
        <Input
          id={`${label}-registrationNo`}
          label={registrationLabel}
          value={party.registrationNo ?? ''}
          onChange={(e) => update('registrationNo', e.target.value)}
          placeholder="شماره ثبت شرکت"
        />
        <Input
          id={`${label}-economicCode`}
          label={economicLabel}
          value={party.economicCode ?? ''}
          onChange={(e) => update('economicCode', e.target.value)}
          placeholder="کد اقتصادی"
        />
        <Input
          id={`${label}-phone`}
          announceError
          error={errors[`${label}-phone`]}
          label="تلفن"
          value={party.phone ?? ''}
          onChange={(e) => update('phone', e.target.value)}
          placeholder="۰۲۱۱۲۳۴۵۶۷۸۹"
          dir="ltr"
        />
        <Input
          id={`${label}-email`}
          announceError
          error={errors[`${label}-email`]}
          label="ایمیل"
          value={party.email ?? ''}
          onChange={(e) => update('email', e.target.value)}
          placeholder="email@example.com"
          dir="ltr"
          type="email"
        />
      </div>
      <div className="grid gap-4">
        <Input
          id={`${label}-address`}
          label="آدرس"
          value={party.address ?? ''}
          onChange={(e) => update('address', e.target.value)}
          placeholder="آدرس کامل"
        />
      </div>
    </div>
  );
}
