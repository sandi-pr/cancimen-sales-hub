import { NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { syncChannelMonthlyRecap } from '@/lib/import-service';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export const maxDuration = 60;

interface SeedBundle {
  meta: Record<string, unknown>;
  sell_in_orders: Array<Record<string, unknown>>;
  sell_in_invoices: Array<Record<string, unknown>>;
  sell_out_daily: Array<Record<string, unknown>>;
  alfa_jtd_jtj: Array<Record<string, unknown>>;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export async function POST() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: 'Supabase belum dikonfigurasi di .env.local.' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Wajib login terlebih dahulu.' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.role !== 'admin_sales') {
      return NextResponse.json(
        { error: 'Hanya Admin Sales yang dapat menjalankan import data awal.' },
        { status: 403 }
      );
    }

    const jsonPath = path.join(process.cwd(), 'src', 'data', 'seed-bundle.json');
    const raw = await readFile(jsonPath, 'utf-8');
    const bundle = JSON.parse(raw) as SeedBundle;

    const { data: batchRow, error: batchErr } = await supabase
      .from('import_batches')
      .insert({
        file_name: 'Paket Data Historis Awal (Agu-Des 2026)',
        file_type: 'seed',
        source_kind: 'historical_seed',
        period_start: '2026-08-01',
        period_end: '2026-12-07',
        row_count:
          bundle.sell_in_orders.length +
          bundle.sell_in_invoices.length +
          bundle.sell_out_daily.length +
          bundle.alfa_jtd_jtj.length,
        total_value: 0,
        notes: 'Import otomatis dari file Excel/CSV bahan awal perusahaan.',
        uploaded_by: user.id,
      })
      .select('id')
      .single();

    if (batchErr || !batchRow) {
      throw new Error(batchErr?.message ?? 'Gagal membuat batch seed.');
    }

    const batchId = batchRow.id as string;

    for (const chunk of chunkArray(bundle.sell_in_orders, 500)) {
      const rows = chunk.map((r) => ({ ...r, import_batch_id: batchId }));
      const { error } = await supabase
        .from('sell_in_orders')
        .upsert(rows, { onConflict: 'so_number' });
      if (error) throw new Error(`Orders seed error: ${error.message}`);
    }

    for (const chunk of chunkArray(bundle.sell_in_invoices, 500)) {
      const rows = chunk.map((r) => ({ ...r, import_batch_id: batchId }));
      const { error } = await supabase
        .from('sell_in_invoices')
        .upsert(rows, { onConflict: 'invoice_number' });
      if (error) throw new Error(`Invoices seed error: ${error.message}`);
    }

    for (const chunk of chunkArray(bundle.sell_out_daily, 500)) {
      const rows = chunk.map((r) => ({ ...r, import_batch_id: batchId }));
      const { error } = await supabase
        .from('sell_out_daily')
        .upsert(rows, { onConflict: 'sale_date,channel,branch,sku_code' });
      if (error) throw new Error(`SellOut seed error: ${error.message}`);
    }

    for (const chunk of chunkArray(bundle.alfa_jtd_jtj, 500)) {
      const rows = chunk.map((r) => ({ ...r, import_batch_id: batchId }));
      const { error } = await supabase
        .from('alfa_jtd_jtj')
        .upsert(rows, {
          onConflict: 'period_type,period_label,product_group,branch',
        });
      if (error) throw new Error(`JTD/JTJ seed error: ${error.message}`);
    }

    // Re-sync monthly recap for seeded Indomaret & Alfamart months so partial uploads before seed are healed
    const { data: custRows } = await supabase
      .from('customers')
      .select('id, channel')
      .in('channel', ['Indomaret', 'Alfamart']);
    const idmCust = custRows?.find((c) => c.channel === 'Indomaret')?.id ?? null;
    const alfaCust = custRows?.find((c) => c.channel === 'Alfamart')?.id ?? null;
    await Promise.all([
      syncChannelMonthlyRecap(supabase, ['2026-11'], 'Indomaret', idmCust, batchId),
      syncChannelMonthlyRecap(supabase, ['2026-11'], 'Alfamart', alfaCust, batchId),
    ]);

    return NextResponse.json({
      ok: true,
      batchId,
      counts: bundle.meta,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menjalankan seed awal.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
