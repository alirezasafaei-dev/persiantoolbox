import type { LeaseData } from '@/lib/contract-lease/types';
import type { SaleAgreementData } from '@/lib/contract-sale/types';
import type { SalonData } from '@/lib/contract-salon/types';
import type { VehicleData } from '@/lib/contract-vehicle/types';

export const contractMarker = 'PT-SAMPLE-2468';
const common = {
  templateId: 'standard' as const,
  additionalClauses: [] as string[],
  description: contractMarker,
  paymentMethod: 'نقدی',
};
const parties = {
  sellerName: 'فروشنده نمونه',
  sellerNationalId: '۰۰۱۲۳۴۵۶۷۹',
  sellerPhone: '٠٩٠٠٠٠٠٠٠٠٠',
  sellerAddress: 'نشانی ساختگی یک',
  buyerName: 'خریدار نمونه',
  buyerNationalId: '٠٠٩٨٧٦٥٤٣٤',
  buyerPhone: '+98 900 000 0001',
  buyerAddress: 'نشانی ساختگی دو',
};
const property = {
  propertyArea: '۸۰٫۵',
  propertyAddress: 'ملک آموزشی',
  deliveryDate: '2027-04-01',
};
const term = { startDate: '2027-04-01', endDate: '2028-03-31' };

export const leaseSample: LeaseData = {
  ...common,
  ...property,
  ...term,
  landlordName: 'موجر نمونه',
  landlordNationalId: parties.sellerNationalId,
  landlordPhone: parties.sellerPhone,
  landlordAddress: parties.sellerAddress,
  tenantName: 'مستأجر نمونه',
  tenantNationalId: parties.buyerNationalId,
  tenantPhone: parties.buyerPhone,
  tenantAddress: parties.buyerAddress,
  propertyPostalCode: '۱۲۳۴۵۶۷۸۹۰',
  depositAmount: '5000000000',
  monthlyRent: '125000000',
  paymentDay: '۵ هر ماه',
  utilityCosts: '',
  subleasePermission: 'دارد',
  witness1: '',
  witness2: 'شاهد نمونه دوم',
};

export const saleSample: SaleAgreementData = {
  ...common,
  ...property,
  ...parties,
  salePrice: '١٬٢٥٠٬٠٠٠٬٠٠٠٬٠٠٠',
  depositAmount: '۵۰۰٬۰۰۰٬۰۰۰',
  contractDate: '2027-03-21',
  possessionDate: '2027-04-01',
};

export const salonSample: SalonData = {
  ...common,
  ...term,
  salonName: 'سالن نمونه',
  salonOwnerName: 'مالک نمونه',
  salonOwnerNationalId: parties.sellerNationalId,
  salonOwnerPhone: parties.sellerPhone,
  salonAddress: parties.sellerAddress,
  workerName: 'متخصص نمونه',
  workerNationalId: parties.buyerNationalId,
  workerPhone: parties.buyerPhone,
  workerAddress: parties.buyerAddress,
  serviceType: 'خدمات ترکیبی',
  servicesOffered: 'آرایش مو',
  workingHours: '۸ صبح تا ۴ عصر',
  workingDays: 'شنبه تا چهارشنبه',
  salaryType: 'ترکیبی (حقوق + کمیسیون)',
  baseSalary: '۵٬۰۰۰٬۰۰۰',
  commissionPercent: '۱۲٫۵',
  paymentDay: 'پایان هر ماه',
  toolsProvided: '',
  toolsProvidedBy: 'کارمند',
  uniformRequired: '',
  hygieneRules: 'ضدعفونی پس از هر نوبت',
  clientPrivacy: 'شرط نمونه حریم خصوصی ۷۸۹',
  witness2: 'شاهد نمونه دوم',
};

export const vehicleSample: VehicleData = {
  ...common,
  ...parties,
  vehicleMake: 'نمونه',
  vehicleModel: 'مدل ۴',
  vehicleYear: '۱۴۰۲',
  vehicleColor: 'سفید',
  plateNumber: '۱۲ ب ۳۴۵ ایران ۶۷',
  vehicleType: 'سواری',
  chassisNumber: 'TEST2468PT9012345',
  engineNumber: 'PT123456',
  mileage: '٠',
  salePrice: '۷۰۰٬۰۰۰٬۰۰۰',
  paymentDate: '2027-03-21',
  deliveryDate: '2027-04-01',
  vehicleCondition: 'سالم',
  insuranceStatus: 'دارای بیمه',
  inspectionStatus: 'معتبر',
  witness2: 'شاهد نمونه دوم',
};
