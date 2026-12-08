import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { MasterClient } from '@/components/MasterClient';
import { requireAuth } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { Customer, CustomerAlias, Product } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function MasterPage() {
  const { profile } = await requireAuth();
  if (profile.role !== 'admin_sales') {
    redirect('/dashboard');
  }

  const supabase = await createClient();
  const [
    { data: customers },
    { data: aliases },
    { data: products },
    { data: batches },
    { data: unmappedOrders },
    { data: unmappedInvoices },
  ] = await Promise.all([
    supabase
      .from('customers')
      .select('*')
      .order('sort_order', { ascending: true }),
    supabase
      .from('customer_aliases')
      .select('*')
      .order('alias_name', { ascending: true }),
    supabase
      .from('products')
      .select('*')
      .order('sku_code', { ascending: true }),
    supabase
      .from('import_batches')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('sell_in_orders')
      .select('raw_customer_name')
      .is('customer_id', null),
    supabase
      .from('sell_in_invoices')
      .select('raw_customer_name')
      .is('customer_id', null),
  ]);

  const unmappedSet = new Set<string>();
  for (const r of unmappedOrders ?? []) {
    if (r.raw_customer_name) unmappedSet.add(r.raw_customer_name.trim());
  }
  for (const r of unmappedInvoices ?? []) {
    if (r.raw_customer_name) unmappedSet.add(r.raw_customer_name.trim());
  }

  return (
    <AppShell profile={profile}>
      <MasterClient
        customers={(customers ?? []) as Customer[]}
        aliases={(aliases ?? []) as CustomerAlias[]}
        products={(products ?? []) as Product[]}
        batches={batches ?? []}
        unmappedRawNames={Array.from(unmappedSet).sort()}
      />
    </AppShell>
  );
}
