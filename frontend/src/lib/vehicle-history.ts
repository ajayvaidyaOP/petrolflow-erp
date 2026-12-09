import Decimal from 'decimal.js';

export interface VehicleCreditEntry {
  id: string; type: string; status?: string; vehicleNumber?: string | null;
  occurredAt: string; amount: string; quantityLitres?: string | null;
  productName?: string; slipNumber?: string; reference?: string;
}

const istDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
export function vehicleCreditHistory(entries: VehicleCreditEntry[], from = '', to = '', search = '') {
  const rows = entries.filter(e => {
    if (e.type !== 'CREDIT_SALE' || (e.status && e.status !== 'POSTED')) return false;
    const instant = new Date(e.occurredAt);
    if (!Number.isFinite(instant.getTime())) return false;
    const date = istDate.format(instant);
    return (!from || date >= from) && (!to || date <= to) &&
      (e.vehicleNumber || 'Unassigned vehicle').toUpperCase().includes(search.trim().toUpperCase());
  }).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  const groups = new Map<string, { vehicle: string; slips: number; amount: Decimal; litres: Decimal; missingQuantity: number }>();
  for (const e of rows) {
    const vehicle = e.vehicleNumber?.trim().toUpperCase() || 'Unassigned vehicle';
    const group = groups.get(vehicle) ?? { vehicle, slips: 0, amount: new Decimal(0), litres: new Decimal(0), missingQuantity: 0 };
    group.slips++;
    group.amount = group.amount.plus(e.amount);
    if (e.quantityLitres && new Decimal(e.quantityLitres).greaterThan(0)) group.litres = group.litres.plus(e.quantityLitres);
    else group.missingQuantity++;
    groups.set(vehicle, group);
  }
  return { rows, groups: [...groups.values()].map(g => ({ ...g, amount: g.amount.toFixed(2), litres: g.litres.toFixed(3) })) };
}
