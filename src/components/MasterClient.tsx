'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Link2, Plus, Trash2 } from 'lucide-react';
import { formatNumberId, formatRupiah } from '@/lib/formatters';
import { syncChannelMonthlyRecap } from '@/lib/import-service';
import { createClient } from '@/lib/supabase/client';
import { ChannelType, Customer, CustomerAlias, Product } from '@/lib/types';

interface BatchRow {
  id: string;
  file_name: string;
  file_type: string;
  source_kind: string;
  period_start: string | null;
  period_end: string | null;
  row_count: number;
  total_value: number;
  notes: string | null;
  created_at: string;
}

interface Props {
  customers: Customer[];
  aliases: CustomerAlias[];
  products: Product[];
  batches: BatchRow[];
  unmappedRawNames: string[];
}

export function MasterClient({
  customers,
  aliases,
  products,
  batches,
  unmappedRawNames,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<'aliases' | 'products' | 'batches'>('aliases');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // New Customer state
  const [newCustName, setNewCustName] = useState('');
  const [newCustChannel, setNewCustChannel] = useState<ChannelType>('Distributor Daerah');

  // New Alias state
  const [aliasInput, setAliasInput] = useState(unmappedRawNames[0] ?? '');
  const [aliasCustId, setAliasCustId] = useState(customers[0]?.id ?? '');

  // New Product state
  const [skuCode, setSkuCode] = useState('');
  const [brand, setBrand] = useState<'CANCIMEN' | 'MAKAROCIZ' | 'LAINNYA'>('CANCIMEN');
  const [productName, setProductName] = useState('');
  const [alfaPlu, setAlfaPlu] = useState('');
  const [idmCode, setIdmCode] = useState('');
  const [priceList, setPriceList] = useState('');

  async function handleAddCustomer(e: FormEvent) {
    e.preventDefault();
    if (!newCustName.trim()) return;
    setBusy(true);
    setMsg(null);
    setErr(null);

    try {
      const supabase = createClient();
      const { data: created, error: cErr } = await supabase
        .from('customers')
        .insert({
          canonical_name: newCustName.trim(),
          channel: newCustChannel,
          sort_order: 50,
        })
        .select('id')
        .single();
      if (cErr) throw new Error(cErr.message);

      if (created?.id) {
        await supabase.from('customer_aliases').upsert(
          { alias_name: newCustName.trim(), customer_id: created.id },
          { onConflict: 'alias_name' }
        );
      }
      setNewCustName('');
      setMsg(`Pelanggan "${newCustName.trim()}" ditambahkan.`);
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Gagal menambah pelanggan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAlias(e: FormEvent) {
    e.preventDefault();
    if (!aliasInput.trim() || !aliasCustId) return;
    setBusy(true);
    setMsg(null);
    setErr(null);

    try {
      const supabase = createClient();
      const trimmed = aliasInput.trim();
      const { error: aErr } = await supabase.from('customer_aliases').upsert(
        { alias_name: trimmed, customer_id: aliasCustId },
        { onConflict: 'alias_name' }
      );
      if (aErr) throw new Error(aErr.message);

      // Backfill existing orders & invoices matching this raw name
      await Promise.all([
        supabase
          .from('sell_in_orders')
          .update({ customer_id: aliasCustId })
          .ilike('raw_customer_name', trimmed),
        supabase
          .from('sell_in_invoices')
          .update({ customer_id: aliasCustId })
          .ilike('raw_customer_name', trimmed),
      ]);

      setAliasInput('');
      setMsg(`Alias "${trimmed}" berhasil dihubungkan dan disinkronkan ke transaksi lama.`);
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Gagal menyimpan alias.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddProduct(e: FormEvent) {
    e.preventDefault();
    if (!skuCode.trim() || !productName.trim()) return;
    setBusy(true);
    setMsg(null);
    setErr(null);

    try {
      const supabase = createClient();
      const { error: pErr } = await supabase.from('products').upsert(
        {
          sku_code: skuCode.trim().toUpperCase(),
          brand,
          product_name: productName.trim(),
          alfa_plu: alfaPlu.trim() || null,
          idm_code: idmCode.trim() || null,
          price_list: priceList ? Number(priceList) : null,
        },
        { onConflict: 'sku_code' }
      );
      if (pErr) throw new Error(pErr.message);

      setSkuCode('');
      setProductName('');
      setAlfaPlu('');
      setIdmCode('');
      setPriceList('');
      setMsg('SKU produk berhasil disimpan.');
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Gagal menyimpan SKU.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRollbackBatch(batch: BatchRow) {
    const ok = window.confirm(
      `Hapus batch "${batch.file_name}"? Semua transaksi dari upload ini akan dihapus dari database.`
    );
    if (!ok) return;

    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const supabase = createClient();

      // Check affected months if batch is IDM/Alfamart Sell Out before cascade delete
      let affectedMonths: string[] = [];
      let affectedChannel: 'Indomaret' | 'Alfamart' | null = null;
      if (batch.source_kind === 'idm_sell_out' || batch.source_kind === 'alfa_sell_out') {
        affectedChannel = batch.source_kind === 'idm_sell_out' ? 'Indomaret' : 'Alfamart';
        const { data: mRows } = await supabase
          .from('sell_out_daily')
          .select('month_key')
          .eq('import_batch_id', batch.id);
        affectedMonths = Array.from(
          new Set((mRows ?? []).map((r) => String(r.month_key)))
        );
      }

      const { error: delErr } = await supabase
        .from('import_batches')
        .delete()
        .eq('id', batch.id);
      if (delErr) throw new Error(delErr.message);

      if (affectedChannel && affectedMonths.length > 0) {
        const cust = customers.find((c) => c.channel === affectedChannel);
        await syncChannelMonthlyRecap(
          supabase,
          affectedMonths,
          affectedChannel,
          cust?.id ?? null,
          null
        );
      }

      setMsg(`Batch "${batch.file_name}" berhasil dihapus.`);
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Gagal menghapus batch.');
    } finally {
      setBusy(false);
    }
  }

  const custById = new Map(customers.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
            Master Data & Riwayat Upload
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Kelola alias nama pelanggan Accurate/Excel, daftar SKU/PLU, dan rollback batch upload bila diperlukan.
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('aliases')}
            className={`rounded-lg px-3 py-1.5 transition ${
              tab === 'aliases' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Pelanggan & Alias ({aliases.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`rounded-lg px-3 py-1.5 transition ${
              tab === 'products' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            SKU / PLU ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('batches')}
            className={`rounded-lg px-3 py-1.5 transition ${
              tab === 'batches' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Riwayat Upload ({batches.length})
          </button>
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {err}
        </div>
      )}

      {tab === 'aliases' && (
        <div className="space-y-6">
          {unmappedRawNames.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs">
              <p className="font-bold text-amber-950">
                Pelanggan di Transaksi yang Belum Terpetakan ({unmappedRawNames.length}):
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {unmappedRawNames.map((nm) => (
                  <button
                    key={nm}
                    type="button"
                    onClick={() => setAliasInput(nm)}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100"
                  >
                    + {nm}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleAddAlias}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Link2 className="h-4 w-4 text-rose-600" />
                Hubungkan Alias Nama Pelanggan
              </h2>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nama Mentah di Excel/Accurate
                </label>
                <input
                  type="text"
                  required
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  placeholder="contoh: PT. INTI CAKRAWALA CITRA (IDM"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Petakan ke Master Pelanggan
                </label>
                <select
                  value={aliasCustId}
                  onChange={(e) => setAliasCustId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.canonical_name} ({c.channel})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                Simpan Alias & Sinkronkan
              </button>
            </form>

            <form
              onSubmit={handleAddCustomer}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Plus className="h-4 w-4 text-rose-600" />
                Tambah Master Pelanggan / Distributor Baru
              </h2>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nama Resmi Pelanggan
                </label>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="contoh: PT. MAJU JAYA DISTRIBUSI"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Channel
                </label>
                <select
                  value={newCustChannel}
                  onChange={(e) => setNewCustChannel(e.target.value as ChannelType)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <option value="Distributor Daerah">Distributor Daerah</option>
                  <option value="Indomaret">Indomaret</option>
                  <option value="Alfamart">Alfamart</option>
                  <option value="Direct / Lainnya">Direct / Lainnya</option>
                  <option value="Non-Komersial">Non-Komersial</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
              >
                Tambah Pelanggan
              </button>
            </form>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Alias (Nama di File)</th>
                  <th className="px-4 py-2.5 font-semibold">Master Pelanggan</th>
                  <th className="px-4 py-2.5 font-semibold">Channel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {aliases.map((a) => {
                  const cust = custById.get(a.customer_id);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-mono text-[11px] text-slate-700">
                        {a.alias_name}
                      </td>
                      <td className="px-4 py-2 font-semibold text-slate-900">
                        {cust?.canonical_name ?? '-'}
                      </td>
                      <td className="px-4 py-2 text-slate-600">{cust?.channel ?? '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddProduct}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-6"
          >
            <input
              type="text"
              required
              value={skuCode}
              onChange={(e) => setSkuCode(e.target.value)}
              placeholder="Kode SKU"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <select
              value={brand}
              onChange={(e) => setBrand(e.target.value as 'CANCIMEN' | 'MAKAROCIZ' | 'LAINNYA')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            >
              <option value="CANCIMEN">CANCIMEN</option>
              <option value="MAKAROCIZ">MAKAROCIZ</option>
              <option value="LAINNYA">LAINNYA</option>
            </select>
            <input
              type="text"
              required
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Nama Produk"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              type="text"
              value={alfaPlu}
              onChange={(e) => setAlfaPlu(e.target.value)}
              placeholder="PLU Alfa (opsional)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="number"
                value={priceList}
                onChange={(e) => setPriceList(e.target.value)}
                placeholder="Harga PL"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="shrink-0 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Tambah
              </button>
            </div>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">SKU Code</th>
                  <th className="px-4 py-2.5 font-semibold">Brand</th>
                  <th className="px-4 py-2.5 font-semibold">Nama Produk</th>
                  <th className="px-4 py-2.5 font-semibold">PLU Alfa</th>
                  <th className="px-4 py-2.5 font-semibold">Kode IDM</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Harga List</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-slate-800">
                      {p.sku_code}
                    </td>
                    <td className="px-4 py-2.5">{p.brand}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{p.product_name}</td>
                    <td className="px-4 py-2.5 font-mono">{p.alfa_plu ?? '-'}</td>
                    <td className="px-4 py-2.5 font-mono">{p.idm_code ?? '-'}</td>
                    <td className="px-4 py-2.5 text-right">
                      {p.price_list ? formatRupiah(Number(p.price_list)) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'batches' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Waktu Upload</th>
                <th className="px-4 py-2.5 font-semibold">Nama File</th>
                <th className="px-4 py-2.5 font-semibold">Sumber</th>
                <th className="px-4 py-2.5 font-semibold">Periode</th>
                <th className="px-4 py-2.5 text-right font-semibold">Baris</th>
                <th className="px-4 py-2.5 text-right font-semibold">Nilai (Rp)</th>
                <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {batches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    Belum ada riwayat upload.
                  </td>
                </tr>
              ) : (
                batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-500">
                      {new Date(b.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {b.file_name}
                    </td>
                    <td className="px-4 py-2.5">{b.source_kind}</td>
                    <td className="px-4 py-2.5">
                      {b.period_start ?? '-'} s/d {b.period_end ?? '-'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {formatNumberId(b.row_count)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {b.total_value ? formatRupiah(Number(b.total_value)) : '-'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRollbackBatch(b)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Rollback
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
