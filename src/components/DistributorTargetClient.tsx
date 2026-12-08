'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Save } from 'lucide-react';
import { formatRupiah, MONTH_SHORT_ID } from '@/lib/formatters';
import { createClient } from '@/lib/supabase/client';
import { Customer } from '@/lib/types';

interface RecapRecord {
  year: number;
  month: number;
  customer_id: string;
  sell_out_value: number;
  source: string;
}

interface TargetRecord {
  year: number;
  customer_id: string;
  target_amount: number;
}

interface Props {
  customers: Customer[];
  recaps: RecapRecord[];
  targets: TargetRecord[];
}

export function DistributorTargetClient({ customers, recaps, targets }: Props) {
  const router = useRouter();
  const [year, setYear] = useState<number>(2026);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const editableCustomers = useMemo(
    () =>
      customers.filter(
        (c) =>
          c.channel === 'Distributor Daerah' ||
          c.channel === 'Indomaret' ||
          c.channel === 'Alfamart'
      ),
    [customers]
  );

  // State map: `${customerId}:${month}` -> string numeric input
  const initialValues = useMemo(() => {
    const m: Record<string, string> = {};
    for (const r of recaps) {
      if (r.year === year) {
        m[`${r.customer_id}:${r.month}`] = String(r.sell_out_value || '');
      }
    }
    return m;
  }, [recaps, year]);

  const initialTargetMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const t of targets) {
      if (t.year === year) {
        m[t.customer_id] = String(t.target_amount || '');
      }
    }
    return m;
  }, [targets, year]);

  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [targetValues, setTargetValues] = useState<Record<string, string>>(initialTargetMap);

  function handleYearChange(newYear: number) {
    setYear(newYear);
    const nextVals: Record<string, string> = {};
    for (const r of recaps) {
      if (r.year === newYear) {
        nextVals[`${r.customer_id}:${r.month}`] = String(r.sell_out_value || '');
      }
    }
    const nextTargets: Record<string, string> = {};
    for (const t of targets) {
      if (t.year === newYear) {
        nextTargets[t.customer_id] = String(t.target_amount || '');
      }
    }
    setValues(nextVals);
    setTargetValues(nextTargets);
  }

  async function handleSaveAll() {
    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const supabase = createClient();
      const recapUpserts: Array<{
        year: number;
        month: number;
        month_key: string;
        customer_id: string;
        sell_out_value: number;
        source: string;
        updated_at: string;
      }> = [];

      const targetUpserts: Array<{
        year: number;
        customer_id: string;
        target_amount: number;
      }> = [];

      for (const c of editableCustomers) {
        const rawT = Number(String(targetValues[c.id] ?? '').replace(/[^\d.-]/g, ''));
        if (Number.isFinite(rawT) && rawT > 0) {
          targetUpserts.push({
            year,
            customer_id: c.id,
            target_amount: Math.round(rawT * 100) / 100,
          });
        }

        for (let m = 1; m <= 12; m++) {
          const rawStr = values[`${c.id}:${m}`];
          if (rawStr === undefined || rawStr === '') continue;
          const num = Number(String(rawStr).replace(/[^\d.-]/g, ''));
          if (!Number.isFinite(num)) continue;

          // Only upsert non-auto entries or modified entries
          const orig = recaps.find(
            (r) => r.year === year && r.month === m && r.customer_id === c.id
          );
          if (orig && Number(orig.sell_out_value) === num) continue;

          recapUpserts.push({
            year,
            month: m,
            month_key: `${year}-${String(m).padStart(2, '0')}`,
            customer_id: c.id,
            sell_out_value: Math.round(num * 100) / 100,
            source: 'manual',
            updated_at: new Date().toISOString(),
          });
        }
      }

      if (targetUpserts.length > 0) {
        const { error: tErr } = await supabase
          .from('annual_targets')
          .upsert(targetUpserts, { onConflict: 'year,customer_id' });
        if (tErr) throw new Error(tErr.message);
      }

      if (recapUpserts.length > 0) {
        const { error: rErr } = await supabase
          .from('channel_monthly_recap')
          .upsert(recapUpserts, { onConflict: 'year,month,customer_id' });
        if (rErr) throw new Error(rErr.message);
      }

      setMessage(
        `Berhasil menyimpan (${recapUpserts.length} perubahan bulanan, ${targetUpserts.length} target tahunan ${year}).`
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
            Input Transisi Distributor Daerah & Target Tahunan
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Gunakan halaman ini untuk mengisi/memperbarui angka Sell Out bulanan distributor daerah (DBA, Cakra, Dios, APS, Weilix, Arjuna) serta target tahunan sebelum file mentah tiap distributor diseragamkan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={year}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value={2025}>Tahun 2025</option>
            <option value={2026}>Tahun 2026</option>
            <option value={2027}>Tahun 2027</option>
          </select>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[1200px] text-left text-xs">
          <thead className="bg-slate-800 text-white">
            <tr>
              <th className="sticky left-0 z-10 bg-slate-800 px-3 py-3 font-semibold">
                Distributor / Channel
              </th>
              <th className="px-2 py-3 font-semibold">Target {year} (Rp)</th>
              {MONTH_SHORT_ID.map((m) => (
                <th key={m} className="px-2 py-3 text-right font-semibold">
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {editableCustomers.map((c) => {
              let rowSum = 0;
              for (let m = 1; m <= 12; m++) {
                rowSum += Number(values[`${c.id}:${m}`] || 0);
              }
              return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5">
                    <p className="font-semibold text-slate-900">{c.canonical_name}</p>
                    <p className="text-[10px] text-slate-400">
                      {c.channel} · Total: {formatRupiah(rowSum, true)}
                    </p>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="number"
                      value={targetValues[c.id] ?? ''}
                      onChange={(e) =>
                        setTargetValues((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder="0"
                      className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-right text-xs font-medium text-slate-800 focus:border-rose-500 focus:bg-white"
                    />
                  </td>
                  {MONTH_SHORT_ID.map((_, idx) => {
                    const m = idx + 1;
                    const key = `${c.id}:${m}`;
                    return (
                      <td key={m} className="px-1.5 py-2">
                        <input
                          type="number"
                          value={values[key] ?? ''}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          placeholder="0"
                          className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs text-slate-800 focus:border-rose-500"
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
