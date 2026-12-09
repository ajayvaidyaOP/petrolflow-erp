import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { accessibleNavigation } from '../lib/navigation';
import { Card, EmptyState, PageHeader } from './ui';

/** Never substitute fabricated transactions for a module that is not connected. */
export function UnavailableModule({ title, description }: { title: string; description: string }) {
  const { can } = useAuth();
  const destinations = accessibleNavigation(can);
  return <div className="space-y-6">
    <PageHeader title={title} description="Not available for live operations" />
    <Card><EmptyState title="This module is not connected" description={description} /></Card>
    {destinations.length > 0 && <section aria-label="Available live workflows" className="flex flex-wrap gap-3">
      {destinations.map((item) => <Link key={item.to} to={item.destination} className="rounded-xl border border-carbon-700 px-4 py-3 text-sm text-accent hover:bg-carbon-800">Open {item.label}</Link>)}
    </section>}
    <p className="text-sm text-ink-400">No sample balances, readings or transactions are shown. Contact your organization owner if you need access to another workflow.</p>
  </div>;
}
