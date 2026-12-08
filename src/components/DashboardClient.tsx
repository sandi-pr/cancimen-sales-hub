'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Printer,
  Rocket,
  Search,
  Sparkles,
  Store,
  TrendingUp,
} from 'lucide-react';
import {
  formatNumberId,
  formatPct,
  formatRupiah,
  MONTH_NAMES_ID,
  MONTH_SHORT_ID,
} from '@/lib/formatters';
import { exportExecutiveReportPdf } from '@/lib/pdf-export';
import { ChannelType, Customer, Profile } from '@/lib/types';

export interface DashboardOrderRow {
  so_number: string;
  po_number: string | null;
  order_date: string;
  month_key: string;
  raw_customer_name: string;
  customer_id: string | null;
  total_amount: number;
  status: string;
}

export interface DashboardInvoiceRow {
  month_key: string;
  customer_id: string | null;
  total_amount: number;
}

export interface DashboardDailySellOutRow {
  sale_date: string;
  month_key: string;
  channel: 'Indomaret' | 'Alfamart' | 'Distributor Daerah';
  customer_id: string | null;
  branch: string;
  sku_code: string;
  product_name: string;
  brand: string;
  qty_pcs: number;
  value_reported: number;
  value_ex_ppn: number;
  value_inc_ppn: number;
}

export interface DashboardJtdRow {
  period_type: 'weekly' | 'monthly';
  period_label: string;
  period_start: string;
  period_end: string;
  product_group: string;
  branch: string;
  jtd_count: number;
  jtj_count: number;
  jtj_pct: number;
  total_value_reported: number;
}

export interface DashboardRecapRow {
  year: number;
  month: number;
  month_key: string;
  customer_id: string;
  sell_out_value: number;
  target_value: number;
  source: string;
}

export interface DashboardTargetRow {
  year: number;
  customer_id: string;
  target_amount: number;
}

interface Props {
  profile: Profile;
  customers: Customer[];
  orders: DashboardOrderRow[];
  invoices: DashboardInvoiceRow[];
  dailySellOut: DashboardDailySellOutRow[];
  jtdRows: DashboardJtdRow[];
  recapRows: DashboardRecapRow[];
  annualTargets: DashboardTargetRow[];
}

const CHANNEL_COLORS: Record<string, string> = {
  Indomaret: '#2563eb',
  Alfamart: '#e11d48',
  'Distributor Daerah': '#d97706',
  'Direct / Lainnya': '#0d9488',
  'Non-Komersial': '#94a3b8',
};

const PRODUCT_GROUP_LABELS: Record<string, string> = {
  CANCIMEN: 'Semua Cancimen (Alfa)',
  MAKAROCIZ: 'Makarociz Cheezymelt (Alfa)',
  '466919': 'PLU 466919 — Batagor Kuah',
  '466920': 'PLU 466920 — Cuanki Pedas',
  '461140': 'PLU 461140 — Makarociz Cup 90g',
};

export function DashboardClient({
  profile,
  customers,
  orders,
  invoices,
  dailySellOut,
  jtdRows,
  recapRows,
  annualTargets,
}: Props) {
  const router = useRouter();
  const isAdmin = profile.role === 'admin_sales';

  const availableYears = useMemo(() => {
    const s = new Set<number>([2026, 2025]);
    recapRows.forEach((r) => s.add(r.year));
    orders.forEach((o) => s.add(Number(o.month_key.slice(0, 4))));
    return Array.from(s).filter(Boolean).sort((a, b) => b - a);
  }, [recapRows, orders]);

  const [selectedYear, setSelectedYear] = useState<number>(availableYears[0] ?? 2026);
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');
  const [selectedChannel, setSelectedChannel] = useState<ChannelType | 'all'>('all');
  const [ppnMode, setPpnMode] = useState<'reported' | 'inc_ppn'>('reported');
  const [trendMode, setTrendMode] = useState<'monthly' | 'daily'>('monthly');
  const [recapTab, setRecapTab] = useState<'sell_out' | 'sell_in'>('sell_out');
  const [dcChannelTab, setDcChannelTab] = useState<'Indomaret' | 'Alfamart'>('Indomaret');

  // JTD/JTJ filters
  const jtdPeriods = useMemo(() => {
    const map = new Map<string, { label: string; type: 'weekly' | 'monthly'; start: string; end: string }>();
    for (const r of jtdRows) {
      const key = `${r.period_type}:${r.period_label}`;
      if (!map.has(key)) {
        map.set(key, {
          label: r.period_label,
          type: r.period_type,
          start: r.period_start,
          end: r.period_end,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.type !== b.type) return a.type === 'monthly' ? -1 : 1;
      return b.label.localeCompare(a.label);
    });
  }, [jtdRows]);

  const [selectedJtdPeriod, setSelectedJtdPeriod] = useState<string>(
    jtdPeriods[0]?.label ?? '2026-11'
  );
  const [selectedJtdGroup, setSelectedJtdGroup] = useState<string>('CANCIMEN');
  const [dcSearch, setDcSearch] = useState('');

  // Seed initial state
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const customerById = useMemo(() => {
    const m = new Map<string, Customer>();
    customers.forEach((c) => m.set(c.id, c));
    return m;
  }, [customers]);

  const hasTransactionData = orders.length > 0 || dailySellOut.length > 0;

  async function handleInitialSeed() {
    setSeeding(true);
    setSeedMessage(null);
    try {
      const res = await fetch('/api/seed-initial', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjalankan import awal.');
      setSeedMessage(
        `Berhasil memuat data historis (${data.counts?.sell_in_orders_count ?? 0} PO, ${data.counts?.sell_out_daily_count ?? 0} baris Sell Out harian, ${data.counts?.alfa_jtd_jtj_count ?? 0} data JTD/JTJ).`
      );
      router.refresh();
    } catch (err) {
      setSeedMessage(err instanceof Error ? err.message : 'Gagal memuat data awal.');
    } finally {
      setSeeding(false);
    }
  }

  const matchesMonth = useCallback(
    (monthKey: string) => {
      const y = Number(monthKey.slice(0, 4));
      const m = Number(monthKey.slice(5, 7));
      if (y !== selectedYear) return false;
      if (selectedMonth !== 'all' && m !== selectedMonth) return false;
      return true;
    },
    [selectedYear, selectedMonth]
  );

  const matchesChannel = useCallback(
    (custId: string | null, explicitChannel?: string) => {
      if (selectedChannel === 'all') return true;
      if (explicitChannel) return explicitChannel === selectedChannel;
      const cust = custId ? customerById.get(custId) : null;
      return cust?.channel === selectedChannel;
    },
    [selectedChannel, customerById]
  );

  const dailyValue = useCallback(
    (d: DashboardDailySellOutRow) =>
      ppnMode === 'inc_ppn' ? d.value_inc_ppn : d.value_reported,
    [ppnMode]
  );

  // Compute adjusted monthly Sell Out when ppnMode === 'inc_ppn' and daily rows exist
  const dailyMonthlyChannelTotals = useMemo(() => {
    const m = new Map<string, number>(); // "YYYY-MM|Channel" -> sum
    for (const d of dailySellOut) {
      const key = `${d.month_key}|${d.channel}`;
      m.set(key, (m.get(key) ?? 0) + dailyValue(d));
    }
    return m;
  }, [dailySellOut, dailyValue]);

  // Filtered KPIs
  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (!matchesMonth(o.month_key)) return false;
        const cust = o.customer_id ? customerById.get(o.customer_id) : null;
        if (cust?.channel === 'Non-Komersial') return false;
        return matchesChannel(o.customer_id);
      }),
    [orders, matchesMonth, matchesChannel, customerById]
  );

  const filteredInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) => matchesMonth(inv.month_key) && matchesChannel(inv.customer_id)
      ),
    [invoices, matchesMonth, matchesChannel]
  );

  const filteredRecap = useMemo(() => {
    return recapRows.filter((r) => {
      if (r.year !== selectedYear) return false;
      if (selectedMonth !== 'all' && r.month !== selectedMonth) return false;
      return matchesChannel(r.customer_id);
    });
  }, [recapRows, selectedYear, selectedMonth, matchesChannel]);

  const totalSellIn = useMemo(
    () => filteredOrders.reduce((s, o) => s + Number(o.total_amount), 0),
    [filteredOrders]
  );

  const totalInvoiceAmount = useMemo(
    () => filteredInvoices.reduce((s, i) => s + Number(i.total_amount), 0),
    [filteredInvoices]
  );

  const poStatusCounts = useMemo(() => {
    const counts = { processed: 0, pending: 0 };
    for (const o of filteredOrders) {
      if (o.status.toLowerCase() === 'terproses') counts.processed++;
      else counts.pending++;
    }
    return counts;
  }, [filteredOrders]);

  const totalSellOut = useMemo(() => {
    if (ppnMode === 'reported') {
      return filteredRecap.reduce((s, r) => s + Number(r.sell_out_value), 0);
    }
    return filteredRecap.reduce((s, r) => {
      const cust = customerById.get(r.customer_id);
      if (cust && (cust.channel === 'Alfamart' || cust.channel === 'Indomaret')) {
        const dailyOverride = dailyMonthlyChannelTotals.get(
          `${r.month_key}|${cust.channel}`
        );
        if (dailyOverride !== undefined) return s + dailyOverride;
      }
      return s + Number(r.sell_out_value);
    }, 0);
  }, [filteredRecap, ppnMode, customerById, dailyMonthlyChannelTotals]);

  const filteredDailySellOut = useMemo(
    () =>
      dailySellOut.filter(
        (d) =>
          matchesMonth(d.month_key) &&
          (selectedChannel === 'all' || d.channel === selectedChannel)
      ),
    [dailySellOut, matchesMonth, selectedChannel]
  );

  const totalQtyPcs = useMemo(
    () => filteredDailySellOut.reduce((s, d) => s + Number(d.qty_pcs), 0),
    [filteredDailySellOut]
  );

  // Target achievement (across distributors/channels that have target_amount > 0)
  const targetStats = useMemo(() => {
    const targetedCustIds = new Set(
      annualTargets
        .filter((t) => t.year === selectedYear && t.target_amount > 0)
        .filter((t) => matchesChannel(t.customer_id))
        .map((t) => t.customer_id)
    );
    const totalTarget = annualTargets
      .filter((t) => t.year === selectedYear && targetedCustIds.has(t.customer_id))
      .reduce((s, t) => {
        const val = Number(t.target_amount);
        return s + (selectedMonth === 'all' ? val : val / 12);
      }, 0);

    const actualOnTargeted = filteredRecap
      .filter((r) => targetedCustIds.has(r.customer_id))
      .reduce((s, r) => s + Number(r.sell_out_value), 0);

    if (totalTarget <= 0) return { target: 0, actual: 0, pct: null as number | null, gapPct: null as number | null };
    const pct = (actualOnTargeted / totalTarget) * 100;
    const gapPct = ((actualOnTargeted - totalTarget) / totalTarget) * 100;
    return { target: totalTarget, actual: actualOnTargeted, pct, gapPct };
  }, [annualTargets, filteredRecap, selectedYear, selectedMonth, matchesChannel]);

  // Monthly Trend Data (Jan-Dec)
  const monthlyTrendData = useMemo(() => {
    return MONTH_SHORT_ID.map((shortName, idx) => {
      const m = idx + 1;
      const mk = `${selectedYear}-${String(m).padStart(2, '0')}`;

      const sellIn = orders
        .filter((o) => {
          if (o.month_key !== mk) return false;
          const cust = o.customer_id ? customerById.get(o.customer_id) : null;
          if (cust?.channel === 'Non-Komersial') return false;
          return matchesChannel(o.customer_id);
        })
        .reduce((s, o) => s + Number(o.total_amount), 0);

      const sellOut = recapRows
        .filter((r) => r.year === selectedYear && r.month === m && matchesChannel(r.customer_id))
        .reduce((s, r) => {
          const cust = customerById.get(r.customer_id);
          if (ppnMode === 'inc_ppn' && cust && (cust.channel === 'Alfamart' || cust.channel === 'Indomaret')) {
            const ov = dailyMonthlyChannelTotals.get(`${mk}|${cust.channel}`);
            if (ov !== undefined) return s + ov;
          }
          return s + Number(r.sell_out_value);
        }, 0);

      return {
        name: shortName,
        month: m,
        sellIn,
        sellOut,
      };
    });
  }, [orders, recapRows, selectedYear, matchesChannel, ppnMode, customerById, dailyMonthlyChannelTotals]);

  // Daily Trend Data (for selected month if daily rows exist)
  const dailyTrendData = useMemo(() => {
    const map = new Map<string, { date: string; indomaret: number; alfamart: number; total: number }>();
    for (const d of filteredDailySellOut) {
      let item = map.get(d.sale_date);
      if (!item) {
        item = { date: d.sale_date.slice(8, 10), indomaret: 0, alfamart: 0, total: 0 };
        map.set(d.sale_date, item);
      }
      const v = dailyValue(d);
      if (d.channel === 'Indomaret') item.indomaret += v;
      else if (d.channel === 'Alfamart') item.alfamart += v;
      item.total += v;
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, val]) => val);
  }, [filteredDailySellOut, dailyValue]);

  // Channel Breakdown
  const channelBreakdown = useMemo(() => {
    const map = new Map<string, { channel: string; sellOut: number; sellIn: number }>();
    const ensure = (ch: string) => {
      if (!map.has(ch)) map.set(ch, { channel: ch, sellOut: 0, sellIn: 0 });
      return map.get(ch)!;
    };

    for (const r of filteredRecap) {
      const cust = customerById.get(r.customer_id);
      const ch = cust?.channel ?? 'Distributor Daerah';
      let v = Number(r.sell_out_value);
      if (ppnMode === 'inc_ppn' && (ch === 'Alfamart' || ch === 'Indomaret')) {
        const ov = dailyMonthlyChannelTotals.get(`${r.month_key}|${ch}`);
        if (ov !== undefined) v = ov;
      }
      ensure(ch).sellOut += v;
    }

    for (const o of filteredOrders) {
      const cust = o.customer_id ? customerById.get(o.customer_id) : null;
      const ch = cust?.channel ?? 'Direct / Lainnya';
      if (ch === 'Non-Komersial') continue;
      ensure(ch).sellIn += Number(o.total_amount);
    }

    return Array.from(map.values())
      .filter((x) => x.sellOut > 0 || x.sellIn > 0)
      .sort((a, b) => b.sellOut - a.sellOut);
  }, [filteredRecap, filteredOrders, customerById, ppnMode, dailyMonthlyChannelTotals]);

  // Top 10 DC & SKU breakdown from sell_out_daily
  const topBranches = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of filteredDailySellOut) {
      if (d.channel !== dcChannelTab) continue;
      m.set(d.branch, (m.get(d.branch) ?? 0) + dailyValue(d));
    }
    return Array.from(m.entries())
      .map(([branch, value]) => ({ branch, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [filteredDailySellOut, dcChannelTab, dailyValue]);

  const skuBreakdown = useMemo(() => {
    const m = new Map<string, { sku: string; name: string; brand: string; value: number; qty: number }>();
    for (const d of filteredDailySellOut) {
      const cur = m.get(d.sku_code) ?? {
        sku: d.sku_code,
        name: d.product_name,
        brand: d.brand,
        value: 0,
        qty: 0,
      };
      cur.value += dailyValue(d);
      cur.qty += d.qty_pcs;
      m.set(d.sku_code, cur);
    }
    return Array.from(m.values()).sort((a, b) => b.value - a.value);
  }, [filteredDailySellOut, dailyValue]);

  // JTD & JTJ Alfamart filtered table
  const filteredJtdRows = useMemo(() => {
    const q = dcSearch.trim().toLowerCase();
    return jtdRows
      .filter(
        (r) =>
          r.period_label === selectedJtdPeriod &&
          r.product_group === selectedJtdGroup &&
          (!q || r.branch.toLowerCase().includes(q))
      )
      .sort((a, b) => b.jtd_count - a.jtd_count);
  }, [jtdRows, selectedJtdPeriod, selectedJtdGroup, dcSearch]);

  const jtdTotals = useMemo(() => {
    const jtd = filteredJtdRows.reduce((s, r) => s + r.jtd_count, 0);
    const jtj = filteredJtdRows.reduce((s, r) => s + r.jtj_count, 0);
    const val = filteredJtdRows.reduce((s, r) => s + Number(r.total_value_reported), 0);
    const pct = jtd > 0 ? (jtj / jtd) * 100 : 0;
    return { jtd, jtj, val, pct };
  }, [filteredJtdRows]);

  // Monthly Recap Matrix (Sell Out vs Sell In)
  const recapMatrix = useMemo(() => {
    if (recapTab === 'sell_out') {
      const custMap = new Map<string, { id: string; name: string; channel: string; sort: number; months: number[]; total: number }>();

      for (const r of recapRows) {
        if (r.year !== selectedYear) continue;
        if (!matchesChannel(r.customer_id)) continue;
        const cust = customerById.get(r.customer_id);
        if (!cust) continue;

        let entry = custMap.get(cust.id);
        if (!entry) {
          entry = {
            id: cust.id,
            name: cust.canonical_name,
            channel: cust.channel,
            sort: cust.sort_order,
            months: new Array(12).fill(0),
            total: 0,
          };
          custMap.set(cust.id, entry);
        }
        let val = Number(r.sell_out_value);
        if (ppnMode === 'inc_ppn' && (cust.channel === 'Alfamart' || cust.channel === 'Indomaret')) {
          const ov = dailyMonthlyChannelTotals.get(`${r.month_key}|${cust.channel}`);
          if (ov !== undefined) val = ov;
        }
        entry.months[r.month - 1] += val;
        entry.total += val;
      }

      return Array.from(custMap.values())
        .map((e) => {
          const tRow = annualTargets.find(
            (t) => t.year === selectedYear && t.customer_id === e.id
          );
          const target = tRow ? Number(tRow.target_amount) : 0;
          const achievementPct = target > 0 ? (e.total / target) * 100 : null;
          return { ...e, target, achievementPct };
        })
        .sort((a, b) => a.sort - b.sort || b.total - a.total);
    }

    // Sell In PO matrix
    const custMap = new Map<string, { id: string; name: string; channel: string; sort: number; months: number[]; total: number }>();
    for (const o of orders) {
      const y = Number(o.month_key.slice(0, 4));
      const m = Number(o.month_key.slice(5, 7));
      if (y !== selectedYear || m < 1 || m > 12) continue;
      if (!matchesChannel(o.customer_id)) continue;

      const cust = o.customer_id ? customerById.get(o.customer_id) : null;
      const key = cust?.id ?? `raw:${o.raw_customer_name}`;
      let entry = custMap.get(key);
      if (!entry) {
        entry = {
          id: key,
          name: cust?.canonical_name ?? o.raw_customer_name,
          channel: cust?.channel ?? 'Direct / Lainnya',
          sort: cust?.sort_order ?? 99,
          months: new Array(12).fill(0),
          total: 0,
        };
        custMap.set(key, entry);
      }
      entry.months[m - 1] += Number(o.total_amount);
      entry.total += Number(o.total_amount);
    }
    return Array.from(custMap.values())
      .map((e) => ({ ...e, target: 0, achievementPct: null as number | null }))
      .sort((a, b) => b.total - a.total);
  }, [
    recapTab,
    recapRows,
    orders,
    selectedYear,
    matchesChannel,
    ppnMode,
    customerById,
    annualTargets,
    dailyMonthlyChannelTotals,
  ]);

  function handleExportPdf() {
    const monthLabel =
      selectedMonth === 'all'
        ? 'Januari–Desember'
        : MONTH_NAMES_ID[selectedMonth - 1];

    exportExecutiveReportPdf({
      year: selectedYear,
      monthLabel,
      channelLabel: selectedChannel === 'all' ? 'Semua Channel' : selectedChannel,
      totalSellIn,
      totalSellOut,
      totalQtyPcs,
      overallAchievementPct: targetStats.pct,
      recapRows: recapMatrix.map((r) => ({
        name: r.name,
        channel: r.channel,
        months: r.months,
        total: r.total,
        target: r.target,
        achievementPct: r.achievementPct,
      })),
      jtdSummaryLabel: `${selectedJtdPeriod} — ${
        PRODUCT_GROUP_LABELS[selectedJtdGroup] ?? selectedJtdGroup
      }`,
      jtdRows: filteredJtdRows.map((r) => ({
        branch: r.branch,
        jtd: r.jtd_count,
        jtj: r.jtj_count,
        pct: Number(r.jtj_pct),
        value: Number(r.total_value_reported),
      })),
    });
  }

  return (
    <div className="space-y-6">
      {/* Initial Seed Helper Banner if transactional tables are still empty */}
      {!hasTransactionData && (
        <div className="no-print rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <h2 className="text-sm font-bold text-amber-950">
                  Data Transaksi Historis Belum Dimuat
                </h2>
                <p className="mt-0.5 text-xs text-amber-800">
                  Database baru memiliki rekap LPD. {isAdmin ? 'Klik tombol di samping untuk langsung memuat paket data awal (1.716 PO, 1.324 Faktur, Sell Out Nov IDM & Alfa + JTD/JTJ).' : 'Minta Admin Sales untuk memuat paket data awal di halaman Upload.'}
                </p>
                {seedMessage && (
                  <p className="mt-2 text-xs font-semibold text-amber-950">
                    {seedMessage}
                  </p>
                )}
              </div>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={handleInitialSeed}
                disabled={seeding}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-60"
              >
                <Rocket className="h-4 w-4" />
                {seeding ? 'Memuat Data Awal...' : 'Muat Data Historis Awal'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header + Filter Controls */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
            Dashboard Eksekutif Sales Cancimen
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Ringkasan Sell In (PO Accurate), Sell Out Ritel & Distributor, serta Monitoring JTD/JTJ
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-rose-500"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          <select
            value={selectedMonth}
            onChange={(e) =>
              setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-rose-500"
          >
            <option value="all">Semua Bulan (Jan–Des)</option>
            {MONTH_NAMES_ID.map((nm, i) => (
              <option key={nm} value={i + 1}>
                {nm}
              </option>
            ))}
          </select>

          <select
            value={selectedChannel}
            onChange={(e) => setSelectedChannel(e.target.value as ChannelType | 'all')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-rose-500"
          >
            <option value="all">Semua Channel</option>
            <option value="Indomaret">Indomaret</option>
            <option value="Alfamart">Alfamart</option>
            <option value="Distributor Daerah">Distributor Daerah</option>
            <option value="Direct / Lainnya">Direct / Lainnya</option>
          </select>

          <select
            value={ppnMode}
            onChange={(e) => setPpnMode(e.target.value as 'reported' | 'inc_ppn')}
            title="Mode Nilai PPN Sell Out"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-rose-500"
          >
            <option value="reported">Nilai LPD (Default)</option>
            <option value="inc_ppn">Est. Inc. PPN 11%</option>
          </select>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:inline-flex"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Total Sell In (PO Masuk)
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatRupiah(totalSellIn, true)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Exact: {formatRupiah(totalSellIn)}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
              {poStatusCounts.processed} Terproses
            </span>
            {poStatusCounts.pending > 0 && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                {poStatusCounts.pending} Proses/Menunggu
              </span>
            )}
            <span className="text-slate-400">
              Faktur: {formatRupiah(totalInvoiceAmount, true)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Total Sell Out
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatRupiah(totalSellOut, true)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Exact: {formatRupiah(totalSellOut)}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
            <TrendingUp className="h-3.5 w-3.5 text-blue-600" />
            <span>
              Qty Ritel Tercatat:{' '}
              <strong className="text-slate-900">
                {formatNumberId(totalQtyPcs)} Pcs
              </strong>
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Pencapaian Target Dist.
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {targetStats.pct !== null ? formatPct(targetStats.pct) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {targetStats.target > 0
              ? `Realisasi ${formatRupiah(targetStats.actual, true)} / Target ${formatRupiah(targetStats.target, true)}`
              : 'Tidak ada target aktif di filter ini'}
          </p>
          {targetStats.gapPct !== null && (
            <div className="mt-3 flex items-center gap-1 text-xs font-semibold">
              {targetStats.gapPct >= 0 ? (
                <span className="inline-flex items-center gap-0.5 text-emerald-600">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  +{formatPct(targetStats.gapPct)} di atas target
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-rose-600">
                  <ArrowDownRight className="h-3.5 w-3.5" />
                  {formatPct(targetStats.gapPct)} vs target
                </span>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Alfamart JTJ / JTD ({selectedJtdPeriod})
          </p>
          <p className="mt-2 text-2xl font-bold text-rose-600">
            {jtdTotals.jtd > 0 ? formatPct(jtdTotals.pct) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {PRODUCT_GROUP_LABELS[selectedJtdGroup] ?? selectedJtdGroup}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
            <Store className="h-3.5 w-3.5 text-rose-600" />
            <span>
              <strong>{formatNumberId(jtdTotals.jtj)}</strong> terjual dari{' '}
              <strong>{formatNumberId(jtdTotals.jtd)}</strong> toko terdisplay
            </span>
          </div>
        </div>
      </div>

      {/* Charts Row 1: Trend + Channel Mix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Tren Sell In vs Sell Out ({selectedYear})
              </h2>
              <p className="text-xs text-slate-500">
                Pantau keselarasan barang masuk PO (Sell In) dan penyerapan konsumen (Sell Out)
              </p>
            </div>
            <div className="no-print inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTrendMode('monthly')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  trendMode === 'monthly'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('daily')}
                disabled={dailyTrendData.length === 0}
                className={`rounded-lg px-2.5 py-1 transition disabled:opacity-40 ${
                  trendMode === 'daily'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Harian Ritel ({dailyTrendData.length}h)
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {trendMode === 'monthly' ? (
                <ComposedChart data={monthlyTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) =>
                      v >= 1_000_000_000
                        ? `${(v / 1_000_000_000).toFixed(1)}M`
                        : `${(v / 1_000_000).toFixed(0)}Jt`
                    }
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="sellIn"
                    name="Sell In (PO)"
                    fill="#334155"
                    radius={[6, 6, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="sellOut"
                    name="Sell Out"
                    stroke="#e11d48"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#e11d48' }}
                  />
                </ComposedChart>
              ) : (
                <BarChart data={dailyTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}Jt`}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="indomaret"
                    name="Indomaret"
                    stackId="a"
                    fill="#2563eb"
                  />
                  <Bar
                    dataKey="alfamart"
                    name="Alfamart"
                    stackId="a"
                    fill="#e11d48"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">
            Kontribusi Channel (Sell Out)
          </h2>
          <p className="text-xs text-slate-500">
            Perbandingan Indomaret, Alfamart & Distributor Daerah
          </p>

          <div className="mt-2 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={channelBreakdown.filter((c) => c.sellOut > 0)}
                  dataKey="sellOut"
                  nameKey="channel"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={3}
                >
                  {channelBreakdown
                    .filter((c) => c.sellOut > 0)
                    .map((entry) => (
                      <Cell
                        key={entry.channel}
                        fill={CHANNEL_COLORS[entry.channel] ?? '#64748b'}
                      />
                    ))}
                </Pie>
                <Tooltip formatter={(v) => formatRupiah(Number(v ?? 0))} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 space-y-2">
            {channelBreakdown.map((ch) => {
              const share = totalSellOut > 0 ? (ch.sellOut / totalSellOut) * 100 : 0;
              return (
                <div
                  key={ch.channel}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor: CHANNEL_COLORS[ch.channel] ?? '#64748b',
                      }}
                    />
                    <span className="font-medium text-slate-700">{ch.channel}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-slate-900">
                      {formatRupiah(ch.sellOut, true)}
                    </span>
                    <span className="ml-1.5 text-slate-400">
                      ({formatPct(share)})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Charts Row 2: Top 10 DC + SKU Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Top 10 DC / Branch Ritel
              </h2>
              <p className="text-xs text-slate-500">
                Berdasarkan data harian Sell Out yang sudah diunggah
              </p>
            </div>
            <div className="no-print inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setDcChannelTab('Indomaret')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  dcChannelTab === 'Indomaret'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Indomaret
              </button>
              <button
                type="button"
                onClick={() => setDcChannelTab('Alfamart')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  dcChannelTab === 'Alfamart'
                    ? 'bg-white text-rose-700 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Alfamart
              </button>
            </div>
          </div>

          {topBranches.length === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-500">
              Belum ada data harian per DC untuk filter periode ini.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topBranches} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 10, fill: '#475569' }}
                    tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}Jt`}
                  />
                  <YAxis
                    dataKey="branch"
                    type="category"
                    width={130}
                    tick={{ fontSize: 10, fill: '#334155' }}
                  />
                  <Tooltip formatter={(v) => formatRupiah(Number(v ?? 0))} />
                  <Bar
                    dataKey="value"
                    name="Sell Out"
                    fill={dcChannelTab === 'Indomaret' ? '#2563eb' : '#e11d48'}
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">
            Performa per SKU / Varian Rasa
          </h2>
          <p className="text-xs text-slate-500">
            Rincian varian Cancimen & Makarociz dari data B2B ritel
          </p>

          {skuBreakdown.length === 0 ? (
            <div className="mt-4 flex h-56 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-500">
              Belum ada rincian SKU pada periode terpilih.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 font-semibold">SKU / Produk</th>
                    <th className="py-2 text-right font-semibold">Qty (Pcs)</th>
                    <th className="py-2 text-right font-semibold">Omzet Sell Out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {skuBreakdown.map((item) => (
                    <tr key={item.sku} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-800">{item.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {item.brand} · {item.sku}
                        </p>
                      </td>
                      <td className="py-2.5 text-right font-medium text-slate-700">
                        {formatNumberId(item.qty)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900">
                        {formatRupiah(item.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Monitoring JTD & JTJ Alfamart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Monitoring JTD & JTJ Alfamart (Per Toko / Wilayah DC)
            </h2>
            <p className="text-xs text-slate-500">
              JTD = toko unik terdisplay (`kode_store`), JTJ = toko unik mencatat penjualan (`value &gt; 0`)
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <select
              value={selectedJtdPeriod}
              onChange={(e) => setSelectedJtdPeriod(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              {jtdPeriods.length === 0 ? (
                <option value="2026-11">Belum ada data JTD</option>
              ) : (
                jtdPeriods.map((p) => (
                  <option key={`${p.type}:${p.label}`} value={p.label}>
                    {p.type === 'monthly' ? `Bulanan: ${p.label}` : `Mingguan: ${p.label} (${p.start.slice(8)}–${p.end.slice(8)})`}
                  </option>
                ))
              )}
            </select>

            <select
              value={selectedJtdGroup}
              onChange={(e) => setSelectedJtdGroup(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              {Object.entries(PRODUCT_GROUP_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={dcSearch}
                onChange={(e) => setDcSearch(e.target.value)}
                placeholder="Cari DC..."
                className="w-36 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 outline-none focus:border-rose-500"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 max-h-96 overflow-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-800 text-white">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Branch / DC</th>
                <th className="px-3 py-2.5 text-right font-semibold">JTD (Terdisplay)</th>
                <th className="px-3 py-2.5 text-right font-semibold">JTJ (Terjual)</th>
                <th className="px-3 py-2.5 font-semibold">% JTJ / JTD</th>
                <th className="px-3 py-2.5 text-right font-semibold">Nilai Sell Out (Rp)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredJtdRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Tidak ada data JTD/JTJ untuk periode & grup ini.
                  </td>
                </tr>
              ) : (
                filteredJtdRows.map((row) => {
                  const pct = Number(row.jtj_pct);
                  const barColor =
                    pct >= 80
                      ? 'bg-emerald-500'
                      : pct >= 65
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                  return (
                    <tr key={`${row.branch}-${row.product_group}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        {row.branch}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-700">
                        {formatNumberId(row.jtd_count)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatNumberId(row.jtj_count)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full ${barColor}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className="font-semibold text-slate-800">
                            {formatPct(pct)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-slate-800">
                        {formatRupiah(Number(row.total_value_reported))}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredJtdRows.length > 0 && (
              <tfoot className="bg-slate-100 font-bold text-slate-900">
                <tr>
                  <td className="px-3 py-2.5">Grand Total ({filteredJtdRows.length} DC)</td>
                  <td className="px-3 py-2.5 text-right">{formatNumberId(jtdTotals.jtd)}</td>
                  <td className="px-3 py-2.5 text-right">{formatNumberId(jtdTotals.jtj)}</td>
                  <td className="px-3 py-2.5">{formatPct(jtdTotals.pct)}</td>
                  <td className="px-3 py-2.5 text-right">{formatRupiah(jtdTotals.val)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Automatic Monthly Table Jan-Dec */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tabel Rekap Bulanan Otomatis ({selectedYear})
            </h2>
            <p className="text-xs text-slate-500">
              Terisi otomatis dari hasil upload file Excel/CSV & rekap distributor (angka dalam Juta Rp, arahkan kursor untuk nominal penuh)
            </p>
          </div>
          <div className="no-print inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setRecapTab('sell_out')}
              className={`rounded-lg px-3 py-1.5 transition ${
                recapTab === 'sell_out'
                  ? 'bg-white text-rose-700 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Sell Out (LPD & Ritel)
            </button>
            <button
              type="button"
              onClick={() => setRecapTab('sell_in')}
              className={`rounded-lg px-3 py-1.5 transition ${
                recapTab === 'sell_in'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Sell In PO (Accurate)
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="bg-slate-800 text-white">
              <tr>
                <th className="sticky left-0 z-10 bg-slate-800 px-3 py-2.5 font-semibold">
                  Pelanggan / Channel
                </th>
                {MONTH_SHORT_ID.map((m) => (
                  <th key={m} className="px-2 py-2.5 text-right font-semibold">
                    {m}
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right font-semibold">Total ({selectedYear})</th>
                {recapTab === 'sell_out' && (
                  <>
                    <th className="px-3 py-2.5 text-right font-semibold">Target</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Ach %</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recapMatrix.length === 0 ? (
                <tr>
                  <td colSpan={16} className="px-4 py-6 text-center text-slate-500">
                    <div className="flex items-center justify-center gap-2">
                      <AlertCircle className="h-4 w-4 text-slate-400" />
                      Belum ada data untuk tahun {selectedYear} di filter ini.
                    </div>
                  </td>
                </tr>
              ) : (
                recapMatrix.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 font-semibold text-slate-800">
                      <div>{row.name}</div>
                      <div className="text-[10px] font-normal text-slate-400">
                        {row.channel}
                      </div>
                    </td>
                    {row.months.map((val, idx) => (
                      <td
                        key={idx}
                        title={val > 0 ? formatRupiah(val) : undefined}
                        className="px-2 py-2 text-right tabular-nums text-slate-700"
                      >
                        {val > 0 ? `${(val / 1_000_000).toFixed(1)} Jt` : '—'}
                      </td>
                    ))}
                    <td
                      title={formatRupiah(row.total)}
                      className="px-3 py-2 text-right font-bold tabular-nums text-slate-900"
                    >
                      {formatRupiah(row.total, true)}
                    </td>
                    {recapTab === 'sell_out' && (
                      <>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {row.target > 0 ? formatRupiah(row.target, true) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {row.achievementPct !== null ? (
                            <span
                              className={
                                row.achievementPct >= 80
                                  ? 'text-emerald-600'
                                  : row.achievementPct >= 50
                                  ? 'text-amber-600'
                                  : 'text-rose-600'
                              }
                            >
                              {formatPct(row.achievementPct)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
