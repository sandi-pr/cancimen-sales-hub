import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { UploadClient } from '@/components/UploadClient';
import { requireAuth } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function UploadPage() {
  const { userId, profile } = await requireAuth();
  if (profile.role !== 'admin_sales') {
    redirect('/dashboard');
  }

  const supabase = await createClient();
  const [{ data: customers }, { data: aliases }, { count }] = await Promise.all([
    supabase.from('customers').select('canonical_name'),
    supabase.from('customer_aliases').select('alias_name'),
    supabase.from('import_batches').select('*', { count: 'exact', head: true }),
  ]);

  const knownAliasesLower = [
    ...(customers ?? []).map((c) => c.canonical_name.trim().toLowerCase()),
    ...(aliases ?? []).map((a) => a.alias_name.trim().toLowerCase()),
  ];

  return (
    <AppShell profile={profile}>
      <UploadClient
        userId={userId}
        knownAliasesLower={knownAliasesLower}
        existingBatchCount={count ?? 0}
      />
    </AppShell>
  );
}
