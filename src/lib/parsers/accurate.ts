import {
  CellValue,
  WorkbookContext,
  streamXlsxSheet,
} from '../xlsx-stream';
import {
  ParseResultPreview,
  ParsedSellInInvoice,
  ParsedSellInOrder,
} from '../types';
import { parseFlexibleDate, parseNumber } from './date-utils';

interface ColMap {
  nomor: number;
  po: number;
  tanggal: number;
  pelanggan: number;
  total: number;
  status: number;
}

function detectColumns(row: CellValue[]): ColMap | null {
  const map: ColMap = {
    nomor: -1,
    po: -1,
    tanggal: -1,
    pelanggan: -1,
    total: -1,
    status: -1,
  };
  for (let i = 0; i < row.length; i++) {
    const cell = String(row[i] ?? '').trim().toLowerCase();
    if (!cell) continue;
    if (cell === 'nomor #' || cell === 'nomor' || cell === 'no. faktur') map.nomor = i;
    else if (cell === 'no. po' || cell === 'no po') map.po = i;
    else if (cell === 'tanggal') map.tanggal = i;
    else if (cell === 'pelanggan' || cell === 'nama pelanggan') map.pelanggan = i;
    else if (cell === 'total' || cell === 'jumlah') map.total = i;
    else if (cell === 'status') map.status = i;
  }
  if (map.nomor >= 0 && map.tanggal >= 0 && map.pelanggan >= 0 && map.total >= 0) {
    return map;
  }
  return null;
}

export function parseAccurateOrdersSheet(
  ctx: WorkbookContext,
  sheetPath: string,
  fileName: string
): ParseResultPreview {
  const orders: ParsedSellInOrder[] = [];
  const warnings: string[] = [];
  const customers = new Set<string>();

  let colMap: ColMap | null = null;
  let rawRowCount = 0;
  let mergedPoCount = 0;

  streamXlsxSheet(ctx, sheetPath, (_rowNum, row) => {
    rawRowCount++;
    const detected = detectColumns(row);
    if (detected) {
      colMap = detected;
      return;
    }
    if (!colMap) return;

    const nomorRaw = row[colMap.nomor];
    const poRaw = colMap.po >= 0 ? row[colMap.po] : null;
    const tglRaw = row[colMap.tanggal];
    const custRaw = row[colMap.pelanggan];
    const totalRaw = row[colMap.total];
    const statusRaw = colMap.status >= 0 ? row[colMap.status] : null;

    const nomor = nomorRaw !== null && nomorRaw !== undefined ? String(nomorRaw).trim() : '';

    // Handle paginated PO continuation lines (e.g. '942' in No. PO column right below page header)
    if (!nomor && poRaw !== null && poRaw !== undefined && !tglRaw && !custRaw) {
      const cont = String(poRaw).trim();
      if (cont && cont.toLowerCase() !== 'no. po' && orders.length > 0) {
        orders[orders.length - 1].po_number += cont;
        mergedPoCount++;
      }
      return;
    }

    if (!nomor || !/^(SO|SQ|DO|SI|INV)/i.test(nomor)) return;

    const orderDate = parseFlexibleDate(tglRaw);
    if (!orderDate) {
      warnings.push(`Baris SO ${nomor} dilewati karena tanggal tidak valid: ${String(tglRaw)}`);
      return;
    }

    const cust = String(custRaw ?? '').trim();
    if (!cust) return;
    customers.add(cust);

    orders.push({
      so_number: nomor,
      po_number: poRaw !== null && poRaw !== undefined ? String(poRaw).trim() : '',
      order_date: orderDate,
      month_key: orderDate.slice(0, 7),
      raw_customer_name: cust,
      total_amount: Math.round(parseNumber(totalRaw) * 100) / 100,
      status: statusRaw ? String(statusRaw).trim() : 'Terproses',
    });
  });

  if (mergedPoCount > 0) {
    warnings.push(
      `${mergedPoCount} nomor PO yang terpotong batas halaman Accurate berhasil digabungkan otomatis.`
    );
  }

  const dates = orders.map((o) => o.order_date).sort();
  const totalValue = orders.reduce((acc, o) => acc + o.total_amount, 0);

  return {
    sourceKind: 'accurate_po',
    fileType: 'xlsx',
    fileName,
    periodStart: dates[0] ?? null,
    periodEnd: dates[dates.length - 1] ?? null,
    rawRowCount,
    outputRowCount: orders.length,
    totalValueReported: Math.round(totalValue * 100) / 100,
    totalValueIncPpn: Math.round(totalValue * 100) / 100,
    totalQtyPcs: 0,
    uniqueCustomers: Array.from(customers).sort(),
    warnings,
    sellInOrders: orders,
  };
}

export function parseAccurateInvoicesSheet(
  ctx: WorkbookContext,
  sheetPath: string,
  fileName: string
): ParseResultPreview {
  const invoices: ParsedSellInInvoice[] = [];
  const warnings: string[] = [];
  const customers = new Set<string>();

  let colMap: ColMap | null = null;
  let rawRowCount = 0;

  streamXlsxSheet(ctx, sheetPath, (_rowNum, row) => {
    rawRowCount++;
    const detected = detectColumns(row);
    if (detected) {
      colMap = detected;
      return;
    }
    if (!colMap) return;

    const invRaw = row[colMap.nomor];
    const invNum = invRaw !== null && invRaw !== undefined ? String(invRaw).trim() : '';
    if (!invNum || invNum.toLowerCase() === 'nomor #') return;

    const invDate = parseFlexibleDate(row[colMap.tanggal]);
    if (!invDate) {
      warnings.push(`Faktur ${invNum} dilewati karena tanggal tidak valid.`);
      return;
    }

    const cust = String(row[colMap.pelanggan] ?? '').trim();
    if (!cust) return;
    customers.add(cust);

    invoices.push({
      invoice_number: invNum,
      invoice_date: invDate,
      month_key: invDate.slice(0, 7),
      raw_customer_name: cust,
      total_amount: Math.round(parseNumber(row[colMap.total]) * 100) / 100,
    });
  });

  const dates = invoices.map((i) => i.invoice_date).sort();
  const totalValue = invoices.reduce((acc, i) => acc + i.total_amount, 0);

  return {
    sourceKind: 'accurate_invoice',
    fileType: 'xlsx',
    fileName,
    periodStart: dates[0] ?? null,
    periodEnd: dates[dates.length - 1] ?? null,
    rawRowCount,
    outputRowCount: invoices.length,
    totalValueReported: Math.round(totalValue * 100) / 100,
    totalValueIncPpn: Math.round(totalValue * 100) / 100,
    totalQtyPcs: 0,
    uniqueCustomers: Array.from(customers).sort(),
    warnings,
    sellInInvoices: invoices,
  };
}
