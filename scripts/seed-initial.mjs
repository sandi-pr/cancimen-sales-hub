import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

async function loadEnvLocal() {
  try {
    const envRaw = await readFile(path.join(process.cwd(), '.env.local'), 'utf-8');
    for (const line of envRaw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx < 0) continue;
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[k]) process.env[k] = v;
    }
  } catch {
    // Ignore if .env.local doesn't exist; use process.env
  }
}

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function main() {
  await loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey || serviceKey.includes('YOUR_SUPABASE')) {
    console.error(
      'Error: Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di app/.env.local terlebih dahulu.'
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false },
  });

  const bundlePath = path.join(process.cwd(), 'src', 'data', 'seed-bundle.json');
  const bundle = JSON.parse(await readFile(bundlePath, 'utf-8'));

  console.log('Membuat batch log historis...');
  const { data: batchRow, error: batchErr } = await supabase
    .from('import_batches')
    .insert({
      file_name: 'CLI Seed Historis (Agu-Des 2026)',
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
      notes: 'CLI npm run seed',
    })
    .select('id')
    .single();

  if (batchErr) throw batchErr;
  const batchId = batchRow.id;

  const tables = [
    ['sell_in_orders', bundle.sell_in_orders, 'so_number'],
    ['sell_in_invoices', bundle.sell_in_invoices, 'invoice_number'],
    ['sell_out_daily', bundle.sell_out_daily, 'sale_date,channel,branch,sku_code'],
    ['alfa_jtd_jtj', bundle.alfa_jtd_jtj, 'period_type,period_label,product_group,branch'],
  ];

  for (const [tbl, rows, conflict] of tables) {
    console.log(`Mengunggah ${rows.length} baris ke ${tbl}...`);
    for (const chunk of chunkArray(rows, 500)) {
      const payload = chunk.map((r) => ({ ...r, import_batch_id: batchId }));
      const { error } = await supabase.from(tbl).upsert(payload, { onConflict: conflict });
      if (error) throw new Error(`${tbl}: ${error.message}`);
    }
  }

  console.log('Selesai! Seluruh data historis berhasil dimuat ke Supabase.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
