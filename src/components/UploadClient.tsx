'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Rocket,
  UploadCloud,
} from 'lucide-react';
import { formatNumberId, formatRupiah } from '@/lib/formatters';
import { savePreviewToSupabase } from '@/lib/import-service';
import { parseFileInBrowser } from '@/lib/parse-file-client';
import { createClient } from '@/lib/supabase/client';
import { ParseResultPreview, SourceKind } from '@/lib/types';

interface Props {
  userId: string;
  knownAliasesLower: string[];
  existingBatchCount: number;
}

const SOURCE_LABELS: Record<SourceKind, string> = {
  accurate_po: 'Accurate — Daftar Pesanan Penjualan (PO/SO)',
  accurate_invoice: 'Accurate — Faktur Penjualan',
  alfa_sell_out: 'Alfamart B2B — Sell Out + JTD/JTJ',
  idm_sell_out: 'Indomaret B2B — Sell Out per DC/SKU',
  distributor_summary: 'Rekap Distributor Daerah',
  historical_seed: 'Paket Data Historis Awal',
};

export function UploadClient({
  userId,
  knownAliasesLower,
  existingBatchCount,
}: Props) {
  const router = useRouter();
  const aliasSet = useMemo(() => new Set(knownAliasesLower), [knownAliasesLower]);

  const [overrideKind, setOverrideKind] = useState<SourceKind | 'auto'>('auto');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParseResultPreview | null>(null);
  const [saveDoneMsg, setSaveDoneMsg] = useState<string | null>(null);

  const [seeding, setSeeding] = useState(false);
  const [seedMsg, setSeedMsg] = useState<string | null>(null);

  const unmappedCustomers = useMemo(() => {
    if (!preview) return [];
    return preview.uniqueCustomers.filter(
      (c) => !aliasSet.has(c.trim().toLowerCase())
    );
  }, [preview, aliasSet]);

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setError(null);
    setSaveDoneMsg(null);
    setPreview(null);
    setParsing(true);
    setProgressMsg(`Membaca & memvalidasi ${file.name}...`);

    try {
      const result = await parseFileInBrowser(
        file,
        overrideKind === 'auto' ? undefined : overrideKind
      );
      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses file.');
    } finally {
      setParsing(false);
      setProgressMsg(null);
    }
  }

  async function handleSaveToDatabase() {
    if (!preview) return;
    setSaving(true);
    setError(null);
    setSaveDoneMsg(null);

    try {
      const supabase = createClient();
      const res = await savePreviewToSupabase(supabase, preview, userId, (msg) =>
        setProgressMsg(msg)
      );
      setSaveDoneMsg(
        `Sukses menyimpan ${formatNumberId(res.insertedCount)} baris data dari "${preview.fileName}". Dashboard Direktur sudah diperbarui!`
      );
      setPreview(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan ke Supabase.');
    } finally {
      setSaving(false);
      setProgressMsg(null);
    }
  }

  async function handleSeedInitial() {
    setSeeding(true);
    setSeedMsg(null);
    setError(null);
    try {
      const res = await fetch('/api/seed-initial', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat paket data awal.');
      setSeedMsg(
        `Berhasil memuat paket historis awal (${data.counts?.sell_in_orders_count ?? 0} PO, ${data.counts?.sell_in_invoices_count ?? 0} Faktur, ${data.counts?.sell_out_daily_count ?? 0} Sell Out harian, ${data.counts?.alfa_jtd_jtj_count ?? 0} JTD/JTJ).`
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data awal.');
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
              Smart Excel & CSV Importer
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload file mentah Accurate (<code>.xlsx</code>), B2B Alfamart (<code>.csv</code> / <code>.xlsx</code>), atau Indomaret (<code>.xlsx</code>) — sistem otomatis membersihkan format, menyatukan PO terpotong, dan menghitung JTD/JTJ.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeedInitial}
            disabled={seeding}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
          >
            <Rocket className="h-4 w-4 text-amber-600" />
            {seeding
              ? 'Memuat Seed Awal...'
              : existingBatchCount > 0
              ? 'Muat Ulang Data Awal (Agu–Des 2026)'
              : 'Muat Data Awal (Agu–Des 2026)'}
          </button>
        </div>

        {seedMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {seedMsg}
          </div>
        )}
      </div>

      {/* Upload Box */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            1. Pilih Jenis File (atau Biarkan Otomatis)
          </label>
          <select
            value={overrideKind}
            onChange={(e) => setOverrideKind(e.target.value as SourceKind | 'auto')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-rose-500"
          >
            <option value="auto">Deteksi Otomatis (Disarankan)</option>
            <option value="alfa_sell_out">Alfamart B2B Sell Out (.csv / .xlsx)</option>
            <option value="idm_sell_out">Indomaret B2B Sell Out (.xlsx)</option>
            <option value="accurate_po">Accurate Daftar Pesanan / PO (.xlsx)</option>
            <option value="accurate_invoice">Accurate Faktur Penjualan (.xlsx)</option>
          </select>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition hover:border-rose-400 hover:bg-rose-50/30">
          {parsing ? (
            <>
              <Loader2 className="h-10 w-10 animate-spin text-rose-600" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                {progressMsg ?? 'Memproses file di browser...'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Untuk file 800 ribu baris (.xlsx besar), proses streaming memakan waktu beberapa detik.
              </p>
            </>
          ) : (
            <>
              <UploadCloud className="h-10 w-10 text-rose-600" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Klik untuk memilih file <code>.csv</code> atau <code>.xlsx</code>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Mendukung CSV B2B Alfamart (pemisah <code>;</code>), Excel gabungan Alfa, Excel IDM, serta laporan berhalaman Accurate.
              </p>
            </>
          )}
          <input
            type="file"
            accept=".csv,.xlsx"
            disabled={parsing || saving}
            onChange={(e) => {
              handleFileSelect(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {saveDoneMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{saveDoneMsg}</span>
          </div>
        )}
      </div>

      {/* Validation Preview */}
      {preview && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Preview Validasi: {preview.fileName}
                </h2>
                <p className="text-xs text-slate-500">
                  Terdeteksi sebagai: <strong>{SOURCE_LABELS[preview.sourceKind]}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreview(null)}
                disabled={saving}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveToDatabase}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {saving ? progressMsg ?? 'Menyimpan...' : 'Simpan ke Database'}
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Rentang Tanggal
              </p>
              <p className="mt-1 text-xs font-bold text-slate-900">
                {preview.periodStart ?? '-'} s/d {preview.periodEnd ?? '-'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Baris Siap Simpan
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatNumberId(preview.outputRowCount)}
                <span className="ml-1 text-[11px] font-normal text-slate-500">
                  (dari {formatNumberId(preview.rawRowCount)} mentah)
                </span>
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Total Nominal (LPD)
              </p>
              <p className="mt-1 text-sm font-bold text-rose-700">
                {formatRupiah(preview.totalValueReported)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Qty / JTD-JTJ
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {preview.alfaJtdJtj?.length
                  ? `${preview.alfaJtdJtj.length} baris JTD/JTJ`
                  : preview.totalQtyPcs > 0
                  ? `${formatNumberId(preview.totalQtyPcs)} Pcs`
                  : `${preview.uniqueCustomers.length} pelanggan`}
              </p>
            </div>
          </div>

          {preview.warnings.length > 0 && (
            <div className="mt-4 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              {preview.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {unmappedCustomers.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <p className="font-bold">
                Ditemukan {unmappedCustomers.length} nama pelanggan baru yang belum punya Alias:
              </p>
              <p className="mt-1 text-amber-800">
                {unmappedCustomers.join(', ')} — data tetap bisa disimpan sekarang, lalu petakan di menu <strong>Master & Riwayat</strong> agar otomatis masuk ke channel yang tepat.
              </p>
            </div>
          )}

          {/* Sample preview rows */}
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Tanggal</th>
                  <th className="px-3 py-2 font-semibold">Referensi / Branch</th>
                  <th className="px-3 py-2 font-semibold">Pelanggan / SKU</th>
                  <th className="px-3 py-2 text-right font-semibold">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.sellInOrders?.slice(0, 8).map((o) => (
                  <tr key={o.so_number}>
                    <td className="px-3 py-2">{o.order_date}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      {o.so_number} / {o.po_number || '-'}
                    </td>
                    <td className="px-3 py-2">
                      {o.raw_customer_name}{' '}
                      <span className="text-[10px] text-slate-400">({o.status})</span>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatRupiah(o.total_amount)}
                    </td>
                  </tr>
                ))}
                {preview.sellInInvoices?.slice(0, 8).map((inv) => (
                  <tr key={inv.invoice_number}>
                    <td className="px-3 py-2">{inv.invoice_date}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{inv.invoice_number}</td>
                    <td className="px-3 py-2">{inv.raw_customer_name}</td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatRupiah(inv.total_amount)}
                    </td>
                  </tr>
                ))}
                {preview.sellOutDaily?.slice(0, 8).map((d, idx) => (
                  <tr key={`${d.sale_date}-${d.branch}-${d.sku_code}-${idx}`}>
                    <td className="px-3 py-2">{d.sale_date}</td>
                    <td className="px-3 py-2">{d.branch}</td>
                    <td className="px-3 py-2">
                      {d.product_name} ({formatNumberId(d.qty_pcs)} pcs)
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatRupiah(d.value_reported)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
