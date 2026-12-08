import type { SupabaseClient } from '@supabase/supabase-js';
import { Customer, CustomerAlias, ParseResultPreview } from './types';

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function fetchCustomerLookup(supabase: SupabaseClient) {
  const [{ data: customers, error: cErr }, { data: aliases, error: aErr }] =
    await Promise.all([
      supabase.from('customers').select('*').order('sort_order', { ascending: true }),
      supabase.from('customer_aliases').select('*'),
    ]);

  if (cErr) throw new Error(cErr.message);
  if (aErr) throw new Error(aErr.message);

  const aliasMap = new Map<string, string>();
  for (const c of (customers ?? []) as Customer[]) {
    aliasMap.set(c.canonical_name.trim().toLowerCase(), c.id);
  }
  for (const a of (aliases ?? []) as CustomerAlias[]) {
    aliasMap.set(a.alias_name.trim().toLowerCase(), a.customer_id);
  }

  return {
    customers: (customers ?? []) as Customer[],
    aliasMap,
  };
}

export async function syncChannelMonthlyRecap(
  supabase: SupabaseClient,
  monthKeys: string[],
  channel: 'Indomaret' | 'Alfamart',
  customerId: string | null,
  batchId: string | null
) {
  if (!customerId || monthKeys.length === 0) return;

  for (const mk of monthKeys) {
    const [year, month] = mk.split('-').map(Number);
    if (!year || !month) continue;

    // Fetch all daily rows for (month_key, channel) using pagination in case > 1000 rows
    let total = 0;
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await supabase
        .from('sell_out_daily')
        .select('value_reported')
        .eq('month_key', mk)
        .eq('channel', channel)
        .range(from, from + pageSize - 1);

      if (error) throw new Error(error.message);
      const rows = data ?? [];
      for (const r of rows) {
        total += Number(r.value_reported ?? 0);
      }
      if (rows.length < pageSize) break;
      from += pageSize;
    }

    const { error: upErr } = await supabase.from('channel_monthly_recap').upsert(
      {
        year,
        month,
        month_key: mk,
        customer_id: customerId,
        sell_out_value: Math.round(total * 100) / 100,
        source: 'auto_import',
        import_batch_id: batchId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'year,month,customer_id' }
    );
    if (upErr) throw new Error(upErr.message);
  }
}

export async function savePreviewToSupabase(
  supabase: SupabaseClient,
  preview: ParseResultPreview,
  userId: string,
  onProgress?: (msg: string) => void
): Promise<{ batchId: string; insertedCount: number }> {
  onProgress?.('Memuat master pelanggan & alias...');
  const { customers, aliasMap } = await fetchCustomerLookup(supabase);

  const resolveCustomerId = (rawName: string): string | null => {
    const key = rawName.trim().toLowerCase();
    return aliasMap.get(key) ?? null;
  };

  onProgress?.('Membuat log batch import...');
  const { data: batchData, error: batchErr } = await supabase
    .from('import_batches')
    .insert({
      file_name: preview.fileName,
      file_type: preview.fileType,
      source_kind: preview.sourceKind,
      period_start: preview.periodStart,
      period_end: preview.periodEnd,
      row_count: preview.outputRowCount,
      total_value: preview.totalValueReported,
      notes: preview.warnings.join(' | '),
      uploaded_by: userId,
    })
    .select('id')
    .single();

  if (batchErr || !batchData) {
    throw new Error(batchErr?.message ?? 'Gagal membuat log batch import.');
  }

  const batchId = batchData.id as string;
  let insertedCount = 0;

  try {
    if (preview.sourceKind === 'accurate_po' && preview.sellInOrders?.length) {
      const payload = preview.sellInOrders.map((o) => ({
        so_number: o.so_number,
        po_number: o.po_number,
        order_date: o.order_date,
        month_key: o.month_key,
        raw_customer_name: o.raw_customer_name,
        customer_id: resolveCustomerId(o.raw_customer_name),
        total_amount: o.total_amount,
        status: o.status,
        import_batch_id: batchId,
        updated_at: new Date().toISOString(),
      }));

      const chunks = chunkArray(payload, 500);
      for (let i = 0; i < chunks.length; i++) {
        onProgress?.(`Menyimpan PO Accurate (${i + 1}/${chunks.length})...`);
        const { error } = await supabase
          .from('sell_in_orders')
          .upsert(chunks[i], { onConflict: 'so_number' });
        if (error) throw new Error(error.message);
        insertedCount += chunks[i].length;
      }
    } else if (preview.sourceKind === 'accurate_invoice' && preview.sellInInvoices?.length) {
      const payload = preview.sellInInvoices.map((inv) => ({
        invoice_number: inv.invoice_number,
        invoice_date: inv.invoice_date,
        month_key: inv.month_key,
        raw_customer_name: inv.raw_customer_name,
        customer_id: resolveCustomerId(inv.raw_customer_name),
        total_amount: inv.total_amount,
        import_batch_id: batchId,
        updated_at: new Date().toISOString(),
      }));

      const chunks = chunkArray(payload, 500);
      for (let i = 0; i < chunks.length; i++) {
        onProgress?.(`Menyimpan Faktur Accurate (${i + 1}/${chunks.length})...`);
        const { error } = await supabase
          .from('sell_in_invoices')
          .upsert(chunks[i], { onConflict: 'invoice_number' });
        if (error) throw new Error(error.message);
        insertedCount += chunks[i].length;
      }
    } else if (
      (preview.sourceKind === 'idm_sell_out' || preview.sourceKind === 'alfa_sell_out') &&
      preview.sellOutDaily?.length
    ) {
      const channel = preview.sourceKind === 'idm_sell_out' ? 'Indomaret' : 'Alfamart';
      const defaultCustomer =
        customers.find((c) => c.channel === channel)?.id ?? null;

      const payload = preview.sellOutDaily.map((d) => ({
        sale_date: d.sale_date,
        month_key: d.month_key,
        channel: d.channel,
        customer_id: defaultCustomer,
        branch: d.branch,
        sku_code: d.sku_code,
        product_name: d.product_name,
        brand: d.brand,
        qty_pcs: d.qty_pcs,
        value_reported: d.value_reported,
        value_ex_ppn: d.value_ex_ppn,
        value_inc_ppn: d.value_inc_ppn,
        import_batch_id: batchId,
      }));

      const chunks = chunkArray(payload, 500);
      for (let i = 0; i < chunks.length; i++) {
        onProgress?.(`Menyimpan Sell Out ${channel} (${i + 1}/${chunks.length})...`);
        const { error } = await supabase
          .from('sell_out_daily')
          .upsert(chunks[i], { onConflict: 'sale_date,channel,branch,sku_code' });
        if (error) throw new Error(error.message);
        insertedCount += chunks[i].length;
      }

      if (preview.sourceKind === 'alfa_sell_out' && preview.alfaJtdJtj?.length) {
        const jtdPayload = preview.alfaJtdJtj.map((j) => ({
          ...j,
          import_batch_id: batchId,
        }));
        const jChunks = chunkArray(jtdPayload, 500);
        for (let i = 0; i < jChunks.length; i++) {
          onProgress?.(`Menyimpan JTD & JTJ Alfamart (${i + 1}/${jChunks.length})...`);
          const { error } = await supabase.from('alfa_jtd_jtj').upsert(jChunks[i], {
            onConflict: 'period_type,period_label,product_group,branch',
          });
          if (error) throw new Error(error.message);
        }
      }

      onProgress?.(`Menyinkronkan rekap bulanan ${channel}...`);
      const monthKeys = Array.from(new Set(preview.sellOutDaily.map((d) => d.month_key)));
      await syncChannelMonthlyRecap(
        supabase,
        monthKeys,
        channel,
        defaultCustomer,
        batchId
      );
    }

    return { batchId, insertedCount };
  } catch (err) {
    // Cleanup incomplete batch on error
    await supabase.from('import_batches').delete().eq('id', batchId);
    throw err;
  }
}
