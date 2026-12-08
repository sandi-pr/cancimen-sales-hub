import { AppShell } from '@/components/AppShell';
import {
  DashboardClient,
  DashboardDailySellOutRow,
  DashboardInvoiceRow,
  DashboardJtdRow,
  DashboardOrderRow,
  DashboardRecapRow,
  DashboardTargetRow,
} from '@/components/DashboardClient';
import { requireAuth } from '@/lib/auth';
import { fetchAllRows } from '@/lib/supabase/query-all';
import { createClient } from '@/lib/supabase/server';
import { Customer } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { profile } = await requireAuth();
  const supabase = await createClient();

  const [
    customers,
    orders,
    invoices,
    dailySellOut,
    jtdRows,
    recapRows,
    annualTargets,
  ] = await Promise.all([
    fetchAllRows<Customer>(
      supabase,
      'customers',
      'id, canonical_name, channel, is_active, sort_order, notes',
      { column: 'sort_order', ascending: true }
    ),
    fetchAllRows<DashboardOrderRow>(
      supabase,
      'sell_in_orders',
      'so_number, po_number, order_date, month_key, raw_customer_name, customer_id, total_amount, status'
    ),
    fetchAllRows<DashboardInvoiceRow>(
      supabase,
      'sell_in_invoices',
      'month_key, customer_id, total_amount'
    ),
    fetchAllRows<DashboardDailySellOutRow>(
      supabase,
      'sell_out_daily',
      'sale_date, month_key, channel, customer_id, branch, sku_code, product_name, brand, qty_pcs, value_reported, value_ex_ppn, value_inc_ppn'
    ),
    fetchAllRows<DashboardJtdRow>(
      supabase,
      'alfa_jtd_jtj',
      'period_type, period_label, period_start, period_end, product_group, branch, jtd_count, jtj_count, jtj_pct, total_value_reported'
    ),
    fetchAllRows<DashboardRecapRow>(
      supabase,
      'channel_monthly_recap',
      'year, month, month_key, customer_id, sell_out_value, target_value, source'
    ),
    fetchAllRows<DashboardTargetRow>(
      supabase,
      'annual_targets',
      'year, customer_id, target_amount'
    ),
  ]);

  return (
    <AppShell profile={profile}>
      <DashboardClient
        profile={profile}
        customers={customers}
        orders={orders}
        invoices={invoices}
        dailySellOut={dailySellOut}
        jtdRows={jtdRows}
        recapRows={recapRows}
        annualTargets={annualTargets}
      />
    </AppShell>
  );
}
