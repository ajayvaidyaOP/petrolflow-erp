import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet, apiList } from '../lib/api';
import { useAuth, useStations } from '../lib/auth';
import { vehicleCreditHistory, type VehicleCreditEntry } from '../lib/vehicle-history';
import { formatINR, formatDateTime, formatLitres } from '../lib/format';
import { Card, EmptyState, ErrorState, Field, Input, LoadingBlock, PageHeader, Select } from '../components/ui';

export default function VehicleHistory() {
  const { can } = useAuth();
  return can('customers.read') ? <LiveVehicleHistory /> : <EmptyState title="Customer ledger access required" description="Vehicle history uses recorded customer credit slips. Ask the owner for Customer credit read access. The former sample dashboard has been retired." />;
}

function LiveVehicleHistory() {
  const { stationId } = useStations();
  const [search, setSearch] = useState('');
  const [customerId, setCustomer] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const customers = useQuery({ queryKey: ['vehicle-customers', search], queryFn: () => apiList<{ id: string; name: string }>(`/catalog/customers?search=${encodeURIComponent(search)}&pageSize=50`) });
  const ledger = useQuery({ queryKey: ['vehicle-ledger', stationId, customerId], queryFn: () => apiGet<{ entries: VehicleCreditEntry[] }>(`/finance/customer-ledger?stationId=${encodeURIComponent(stationId!)}&customerId=${encodeURIComponent(customerId)}`), enabled: !!stationId && !!customerId });
  const invalidRange = !!from && !!to && from > to;
  const history = vehicleCreditHistory(ledger.data?.entries ?? [], from, to, vehicle);
  return <div className="space-y-4">
    <PageHeader title="Vehicle credit history" description="Recorded customer credit sales at the selected station. Cash sales, mileage, loyalty points and outstanding-by-vehicle are not inferred." />
    <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Find customer"><Input value={search} onChange={e => { setSearch(e.target.value); setCustomer(''); }} placeholder="Search name, code or phone" /></Field>
      <Field label="Customer"><Select value={customerId} onChange={e => setCustomer(e.target.value)}><option value="">Select customer</option>{customers.data?.data.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      <Field label="Vehicle number"><Input value={vehicle} onChange={e => setVehicle(e.target.value)} placeholder="Filter recorded vehicle number" /></Field>
      <Field label="From date (IST)"><Input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
      <Field label="To date (IST)"><Input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
      <p className="self-center text-xs text-ink-400">Customer search shows up to 50 matches. Refine the search to locate another account.</p>
    </Card>
    {customers.isError && <ErrorState error={customers.error} onRetry={() => void customers.refetch()} />}
    {invalidRange ? <p role="alert" className="text-danger">From date cannot be after To date.</p> : !stationId ? <EmptyState title="Select a station" /> : !customerId ? <EmptyState title="Select a customer to view recorded vehicle credit sales" /> : ledger.isLoading ? <LoadingBlock rows={5} /> : ledger.isError ? <ErrorState error={ledger.error} onRetry={() => void ledger.refetch()} /> : !history.rows.length ? <EmptyState title="No matching recorded credit sales" description="Change the customer, vehicle or date filters. No sample transactions are substituted." /> : <>
      <Card><div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="p-4 text-left font-bold">Vehicle totals · filtered credit sales only</caption><thead><tr><th className="p-3">Vehicle</th><th className="p-3">Slips</th><th className="p-3">Recorded litres</th><th className="p-3">Credit sales</th></tr></thead><tbody>{history.groups.map(g => <tr key={g.vehicle} className="border-t border-carbon-700"><td className="p-3">{g.vehicle}</td><td className="p-3">{g.slips}</td><td className="p-3">{formatLitres(g.litres)}{g.missingQuantity > 0 && <span className="block text-xs text-ink-400">Quantity absent on {g.missingQuantity} slip(s)</span>}</td><td className="p-3">{formatINR(g.amount)}</td></tr>)}</tbody></table></div></Card>
      <Card><div className="max-h-[32rem] overflow-auto"><table className="w-full text-left text-sm"><caption className="p-4 text-left font-bold">Source credit slips</caption><thead><tr><th className="p-3">Date (IST)</th><th className="p-3">Vehicle / slip</th><th className="p-3">Product</th><th className="p-3">Litres</th><th className="p-3">Amount</th></tr></thead><tbody>{history.rows.map(e => <tr key={e.id} className="border-t border-carbon-700"><td className="p-3 whitespace-nowrap">{formatDateTime(e.occurredAt)}</td><td className="p-3">{e.vehicleNumber || 'Unassigned vehicle'}<span className="block text-xs text-ink-400">{e.slipNumber || e.reference || e.id}</span></td><td className="p-3">{e.productName || '—'}</td><td className="p-3">{formatLitres(e.quantityLitres)}</td><td className="p-3">{formatINR(e.amount)}</td></tr>)}</tbody></table></div></Card>
    </>}
  </div>;
}
