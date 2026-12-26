export { formatDate, getCurrentDate, toPersianDigits } from '@/lib/contract-tools/civil-date';

export function createVehicleContractId(): string {
  return `veh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
