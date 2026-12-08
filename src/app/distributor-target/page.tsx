import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { DistributorTargetClient } from '@/components/DistributorTargetClient';
import { requireAuth } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { Customer } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function DistributorTargetPage() {
  const { profile } = await requireAuth();
  if (profile.role !== 'admin_sales') {
    redirect('/dashboard');
  }

  const supabase = await createClient();
  const [{ data: customers }, { data: recaps }, { data: targets }] =
    await Promise.all([
      supabase
        .from('customers')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabase
        .from('channel_monthly_recap')
        .select('year, month, customer_id, sell_out_value, source'),
      supabase
        .from('annual_targets')
        .select('year, customer_id, target_amount'),
    ]);

  return (
    <AppShell profile={profile}>
      <DistributorTargetClient
        customers={(customers ?? []) as Customer[]}
        recaps={recaps ?? []}
        targets={targets ?? []}
      />
    </AppShell>
  );
}
