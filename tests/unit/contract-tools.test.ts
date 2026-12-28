import { describe, it, expect } from 'vitest';
import { renderContract, hashText } from '@/lib/contract-tools/render';
import {
  rentalLeaseTemplate,
  constructionContractorTemplate,
  getTemplate,
  getAllTemplates,
} from '@/lib/contract-tools/templates';
import {
  DISCLAIMER,
  DRAFT_WATERMARK,
  validateRentalLease,
  validateConstructionContractor,
} from '@/lib/contract-tools/types';

describe('Contract Tools', () => {
  describe('Templates', () => {
    it('has exactly 2 templates', () => {
      expect(getAllTemplates()).toHaveLength(2);
    });

    it('getTemplate returns rental-lease', () => {
      const t = getTemplate('rental-lease');
      expect(t).toBeDefined();
      expect(t?.templateId).toBe('rental-lease');
      expect(t?.title).toContain('اجاره');
    });

    it('getTemplate returns construction-contractor', () => {
      const t = getTemplate('construction-contractor');
      expect(t).toBeDefined();
      expect(t?.templateId).toBe('construction-contractor');
    });

    it('getTemplate returns undefined for unknown', () => {
      expect(getTemplate('unknown')).toBeUndefined();
    });

    it('all templates have required fields', () => {
      for (const t of getAllTemplates()) {
        expect(t.templateId).toBeTruthy();
        expect(t.version).toBeTruthy();
        expect(t.title).toBeTruthy();
        expect(t.description).toBeTruthy();
        expect(t.fields.length).toBeGreaterThan(0);
        expect(t.requiredFields.length).toBeGreaterThan(0);
        expect(t.clauses.length).toBeGreaterThan(0);
        expect(t.pricingTier).toBe('free');
        expect(t.reviewStatus).toBe('needs-legal-review');
      }
    });

    it('rental template has landlord, tenant, property fields', () => {
      const fields = rentalLeaseTemplate.fields.map((f) => f.group);
      expect(fields).toContain('landlord');
      expect(fields).toContain('tenant');
      expect(fields).toContain('property');
    });
  });

  describe('Rental Lease Validation', () => {
    it('returns errors for empty inputs', () => {
      const errors = validateRentalLease({});
      expect(Object.keys(errors).length).toBeGreaterThan(0);
      expect(errors['landlord.name']).toContain('الزامی');
    });

    it('returns empty for valid inputs', () => {
      const errors = validateRentalLease({
        'landlord.name': 'علی رضایی',
        'landlord.nationalId': '۰۰۱۲۳۴۵۶۷۹',
        'landlord.phone': '09121234567',
        'landlord.address': 'تهران',
        'tenant.name': 'محمد محمدی',
        'tenant.nationalId': '0098765434',
        'tenant.phone': '09351234567',
        'tenant.address': 'تهران',
        'property.address': 'خیابان ولیعصر',
        'property.postalCode': '1234567890',
        'property.area': '85',
        'property.deedType': 'ششدانگ',
        signingDate: '1405/03/31',
        startDate: '1405/04/01',
        endDate: '1406/04/01',
        deliveryDate: '1405/04/05',
        depositAmount: '۵۰۰٬۰۰۰٬۰۰۰',
        monthlyRent: '15000000',
        paymentDay: 'اول هر ماه',
        paymentMethod: 'انتقال بانکی',
      });
      expect(Object.keys(errors)).toHaveLength(0);
    });

    it('validates national ID format', () => {
      const errors = validateRentalLease({
        'landlord.nationalId': '123',
        'tenant.nationalId': '123',
      });
      expect(errors['landlord.nationalId']).toContain('۱۰ رقمی');
    });

    it('rejects invalid identifiers, phone, postal code, amounts, area and dates', () => {
      const inputs = {
        'landlord.nationalId': '۰۰۰۰۰۰۰۰۰۰',
        'tenant.nationalId': '0012345678',
        'landlord.phone': 'تلفن',
        'property.postalCode': '0000000000',
        'property.area': '-۲۰',
        depositAmount: '-۱',
        monthlyRent: '۱,۰۰',
        paymentDay: '۳۲',
        startDate: '2026-03-21',
        endDate: '2026-03-20',
        deliveryDate: '۱۴۰۵/۱۳/۰۱',
      };
      const errors = validateRentalLease(inputs);
      for (const key of Object.keys(inputs).filter((key) => key !== 'startDate')) {
        expect(errors[key], key).toBeTruthy();
      }
    });

    it('keeps Persian decimal areas, landlines, formatted mobile numbers and zero-deposit rent', () => {
      const inputs = {
        'landlord.phone': '۰۲۱-۲۲۲۲۲۲۲۲',
        'tenant.phone': '+۹۸۹۱۲۱۲۳۴۵۶۷',
        'property.area': '۸۵٫۵',
        depositAmount: '۰',
        monthlyRent: '١٥٠٠٠٠٠٠',
        paymentDay: '۵',
      };
      const errors = validateRentalLease(inputs);
      for (const key of Object.keys(inputs)) expect(errors[key], key).toBeUndefined();
    });
  });

  describe('Construction Contractor Validation', () => {
    it('returns errors for empty inputs', () => {
      const errors = validateConstructionContractor({});
      expect(Object.keys(errors).length).toBeGreaterThan(0);
    });

    it('returns empty for valid inputs', () => {
      const errors = validateConstructionContractor({
        'client.name': 'کارفرما',
        'client.nationalId': '0012345679',
        'client.phone': '09121234567',
        'client.address': 'تهران',
        'contractor.name': 'پیمانکار',
        'contractor.nationalId': '0098765434',
        'contractor.phone': '09351234567',
        'contractor.address': 'تهران',
        projectTitle: 'ساخت ویلا',
        projectAddress: 'شمیرانات',
        scopeOfWork: 'طراحی و اجرا',
        deliverables: 'نقشه و نظارت',
        signingDate: '1405/03/31',
        startDate: '1405/04/01',
        endDate: '1406/01/01',
        contractAmount: '500000000',
        advancePayment: '150000000',
        paymentStructure: JSON.stringify({
          version: 1,
          rows: [{ milestone: 'تکمیل سازه', amount: '200000000' }],
          balanceDue: 'تحویل نهایی',
        }),
      });
      expect(Object.keys(errors)).toHaveLength(0);
    });

    it('rejects malformed parties, impossible dates and excessive advances', () => {
      const errors = validateConstructionContractor({
        'client.nationalId': '0000000000',
        'contractor.phone': 'wrong',
        startDate: '2026-02-29',
        endDate: '2026-03-01',
        contractAmount: '۱۰۰٬۰۰۰',
        advancePayment: '100001',
      });
      for (const key of ['client.nationalId', 'contractor.phone', 'startDate', 'advancePayment']) {
        expect(errors[key], key).toBeTruthy();
      }
      for (const contractAmount of ['0', '-5', '2e3', '1.2', '999999999999999999']) {
        expect(validateConstructionContractor({ contractAmount })['contractAmount']).toBeTruthy();
      }
    });
  });

  describe('Rental Lease Rendering', () => {
    const inputs: Record<string, string> = {
      'landlord.name': 'علی رضایی',
      'landlord.nationalId': '0012345678',
      'landlord.phone': '09121234567',
      'landlord.address': 'تهران، ولیعصر',
      'tenant.name': 'محمد محمدی',
      'tenant.nationalId': '0098765432',
      'tenant.phone': '09351234567',
      'tenant.address': 'تهران، آزادی',
      'property.address': 'تهران، ولیعصر ۱۰',
      'property.postalCode': '1234567890',
      'property.area': '85',
      'property.deedType': 'ششدانگ',
      startDate: '1405/04/01',
      endDate: '1406/04/01',
      deliveryDate: '1405/04/05',
      depositAmount: '500000000',
      monthlyRent: '15000000',
      paymentDay: 'اول هر ماه',
      paymentMethod: 'انتقال بانکی',
    };

    it('renders contract text with entered names', () => {
      const text = renderContract(
        'rental-lease',
        rentalLeaseTemplate,
        inputs,
        ['default-obligations', 'default-maintenance'],
        true,
      );
      expect(text).toContain('علی رضایی');
      expect(text).toContain('محمد محمدی');
      expect(text).toContain('قرارداد اجاره مسکونی');
    });

    it('renders with watermark when requested', () => {
      const text = renderContract('rental-lease', rentalLeaseTemplate, inputs, [], true);
      expect(text).toContain(DRAFT_WATERMARK);
    });

    it('renders without watermark when not requested', () => {
      const text = renderContract('rental-lease', rentalLeaseTemplate, inputs, [], false);
      expect(text).not.toContain(DRAFT_WATERMARK);
    });

    it('includes disclaimer', () => {
      const text = renderContract('rental-lease', rentalLeaseTemplate, inputs, [], true);
      expect(text).toContain(DISCLAIMER);
    });

    it('includes financial amounts', () => {
      const text = renderContract('rental-lease', rentalLeaseTemplate, inputs, [], true);
      expect(text).toContain('۵۰۰۰۰۰۰۰۰');
      expect(text).toContain('۱۵۰۰۰۰۰۰');
    });

    it('includes selected clauses', () => {
      const text = renderContract(
        'rental-lease',
        rentalLeaseTemplate,
        inputs,
        ['default-obligations'],
        true,
      );
      expect(text).toContain('تعهدات مستأجر');
    });

    it('renders the signing day independently and resolves selected optional clauses', () => {
      const text = renderContract(
        'rental-lease',
        rentalLeaseTemplate,
        {
          ...inputs,
          signingDate: '2026-03-19',
          startDate: '2026-03-21',
          parkingNumber: 'A-7',
          storageArea: '۱۲٫۵',
          utilityCosts: '',
          subleasePermission: 'بدون اجازه',
          witness1: '',
          witness2: 'شاهد دوم',
        },
        ['optional-parking', 'optional-storage', 'default-obligations'],
        false,
      );
      expect(text).toContain('تاریخ تنظیم: ۲۰۲۶-۰۳-۱۹ (میلادی)');
      expect(text).toContain('تاریخ شروع اجاره: ۲۰۲۶-۰۳-۲۱ (میلادی)');
      expect(text).toContain('A-۷');
      expect(text).toContain('۱۲٫۵ متر مربع');
      expect(text).toContain('اجاره مجدد: بدون اجازه');
      expect(text).not.toContain('بدون اجازه کتبی موجر خودداری');
      expect(text).toContain('شاهد دوم');
      expect(text).not.toContain('...');
    });

    it('excludes unselected clauses', () => {
      const text = renderContract('rental-lease', rentalLeaseTemplate, inputs, [], true);
      expect(text).not.toContain('تعهدات مستأجر');
    });

    it('renders signature blocks', () => {
      const text = renderContract('rental-lease', rentalLeaseTemplate, inputs, [], true);
      expect(text).toContain('امضای موجر');
      expect(text).toContain('امضای مستأجر');
    });
  });

  describe('Construction Contractor Rendering', () => {
    it('keeps entered registration numbers and a selected, specified warranty term', () => {
      const text = renderContract(
        'construction-contractor',
        constructionContractorTemplate,
        {
          signingDate: '۱۴۰۵/۰۱/۰۲',
          'client.registrationNo': '4312',
          'contractor.registrationNo': '9123',
          warrantyMonths: '18',
        },
        ['construction-warranty'],
        false,
      );
      expect(text).toContain('تاریخ تنظیم: ۱۴۰۵/۰۱/۰۲ (شمسی)');
      expect(text).toContain('شماره ثبت: ۴۳۱۲');
      expect(text).toContain('شماره ثبت: ۹۱۲۳');
      expect(text).toContain('۱۸ ماه');
      expect(text).not.toContain('...');
    });
    const inputs: Record<string, string> = {
      'client.name': 'کارفرما',
      'client.nationalId': '0012345678',
      'client.phone': '09121234567',
      'client.address': 'تهران',
      'contractor.name': 'پیمانکار',
      'contractor.nationalId': '0098765432',
      'contractor.phone': '09351234567',
      'contractor.address': 'تهران',
      projectTitle: 'ساخت ویلا',
      projectAddress: 'شمیرانات',
      scopeOfWork: 'طراحی و اجرا',
      deliverables: 'نقشه و نظارت',
      startDate: '1405/04/01',
      endDate: '1406/01/01',
      contractAmount: '500000000',
      advancePayment: '150000000',
      paymentStructure: JSON.stringify({
        version: 1,
        rows: [{ milestone: 'تکمیل سازه', amount: '200000000' }],
        balanceDue: 'تحویل نهایی',
      }),
    };

    it('renders contract with project details', () => {
      const text = renderContract(
        'construction-contractor',
        constructionContractorTemplate,
        inputs,
        ['construction-scope', 'construction-obligations'],
        true,
      );
      expect(text).toContain('ساخت ویلا');
      expect(text).toContain('پیمانکاری');
      expect(text).toContain('کارفرما');
      expect(text).toContain('پیمانکار');
    });

    it('includes disclaimer', () => {
      const text = renderContract(
        'construction-contractor',
        constructionContractorTemplate,
        inputs,
        [],
        true,
      );
      expect(text).toContain(DISCLAIMER);
    });

    it('renders signature blocks', () => {
      const text = renderContract(
        'construction-contractor',
        constructionContractorTemplate,
        inputs,
        [],
        true,
      );
      expect(text).toContain('امضای کارفرما');
      expect(text).toContain('امضای پیمانکار');
    });
  });

  describe('Unsupported template', () => {
    it('returns error message for unknown template', () => {
      const text = renderContract('unknown' as any, {} as any, {}, [], true);
      expect(text).toContain('پشتیبانی نمی‌شود');
    });
  });

  describe('Hash function', () => {
    it('produces consistent hash', async () => {
      const hash1 = await hashText('test contract');
      const hash2 = await hashText('test contract');
      expect(hash1).toBe(hash2);
    });

    it('produces different hash for different text', async () => {
      const hash1 = await hashText('contract A');
      const hash2 = await hashText('contract B');
      expect(hash1).not.toBe(hash2);
    });
  });

  describe('No legal guarantee wording', () => {
    it('disclaimer does not contain legal guarantee terms', () => {
      expect(DISCLAIMER).not.toContain('تضمین');
      expect(DISCLAIMER).not.toContain('عتبر حقوقی');
      expect(DISCLAIMER).not.toContain('جایگزین وکیل');
    });

    it('disclaimer explicitly states not a replacement', () => {
      expect(DISCLAIMER).toContain('جایگزین مشاوره حقوقی');
      expect(DISCLAIMER).toContain('نیست');
    });
  });
});
