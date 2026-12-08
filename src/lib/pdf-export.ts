'use client';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatPct, formatRupiah, MONTH_SHORT_ID } from './formatters';

export interface PdfRecapRow {
  name: string;
  channel: string;
  months: number[]; // length 12
  total: number;
  target: number;
  achievementPct: number | null;
}

export interface PdfJtdRow {
  branch: string;
  jtd: number;
  jtj: number;
  pct: number;
  value: number;
}

export function exportExecutiveReportPdf(params: {
  year: number;
  monthLabel: string;
  channelLabel: string;
  totalSellIn: number;
  totalSellOut: number;
  totalQtyPcs: number;
  overallAchievementPct: number | null;
  recapRows: PdfRecapRow[];
  jtdSummaryLabel: string;
  jtdRows: PdfJtdRow[];
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Title Header
  doc.setFillColor(190, 18, 60); // rose-700
  doc.rect(0, 0, 297, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('CANCIMEN SALES HUB & ANALYTICS — LAPORAN EKSEKUTIF', 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `PT Antaboga Pangan Nusantara  |  Periode: ${params.monthLabel} (${params.year})  |  Channel: ${params.channelLabel}`,
    14,
    16
  );

  // KPI Summary Boxes
  doc.setTextColor(15, 23, 42);
  const kpis = [
    { label: 'Total Sell In (PO)', val: formatRupiah(params.totalSellIn) },
    { label: 'Total Sell Out', val: formatRupiah(params.totalSellOut) },
    { label: 'Qty Sell Out (Tercatat)', val: `${params.totalQtyPcs.toLocaleString('id-ID')} Pcs` },
    {
      label: 'Pencapaian Target Dist.',
      val:
        params.overallAchievementPct !== null
          ? formatPct(params.overallAchievementPct)
          : '-',
    },
  ];

  kpis.forEach((k, idx) => {
    const x = 14 + idx * 68;
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, 25, 64, 18, 2, 2, 'FD');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, 31);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(k.val, x + 3, 39);
  });

  // Table 1: Rekap Bulanan Jan-Des Sell Out
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Rekap Sell Out Bulanan Tahun ${params.year} (Juta Rp)`, 14, 51);

  const headCols = [
    'Distributor / Channel',
    ...MONTH_SHORT_ID,
    'Total (Rp)',
    'Target (Rp)',
    'Ach %',
  ];

  const bodyRows = params.recapRows.map((r) => [
    r.name,
    ...r.months.map((m) => (m > 0 ? (m / 1_000_000).toFixed(1) : '-')),
    formatRupiah(r.total, true),
    r.target > 0 ? formatRupiah(r.target, true) : '-',
    r.achievementPct !== null ? formatPct(r.achievementPct) : '-',
  ]);

  autoTable(doc, {
    startY: 54,
    head: [headCols],
    body: bodyRows,
    styles: { fontSize: 7, cellPadding: 1.5 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    columnStyles: {
      0: { cellWidth: 44, fontStyle: 'bold' },
      13: { halign: 'right', fontStyle: 'bold' },
      14: { halign: 'right' },
      15: { halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index >= 1 && data.column.index <= 12) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  // Page 2: JTD & JTJ Alfamart (if available)
  if (params.jtdRows.length > 0) {
    doc.addPage();
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Monitoring JTD & JTJ Alfamart — ${params.jtdSummaryLabel}`, 14, 16);

    autoTable(doc, {
      startY: 22,
      head: [['Branch / DC', 'JTD (Toko Terdisplay)', 'JTJ (Toko Terjual)', '% JTJ/JTD', 'Nilai Sell Out (Rp)']],
      body: params.jtdRows.map((r) => [
        r.branch,
        r.jtd.toLocaleString('id-ID'),
        r.jtj.toLocaleString('id-ID'),
        formatPct(r.pct),
        formatRupiah(r.value),
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [190, 18, 60], textColor: 255 },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' },
        4: { halign: 'right' },
      },
    });
  }

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`Laporan_Cancimen_${params.year}_${stamp}.pdf`);
}
