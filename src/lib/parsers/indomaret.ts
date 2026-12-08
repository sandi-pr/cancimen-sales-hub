import { WorkbookContext, streamXlsxSheet } from '../xlsx-stream';
import { ParseResultPreview, ParsedSellOutDaily } from '../types';
import { parseFlexibleDate, parseNumber } from './date-utils';

function mapIdmSku(productName: string): { skuCode: string; brand: string } {
  const upper = productName.toUpperCase();
  if (upper.includes('20143801') || upper.includes('EXTRA PEDAS')) {
    return { skuCode: 'CANCIMEN-EP-75', brand: 'CANCIMEN' };
  }
  if (upper.includes('20143800') || upper.includes('KEJU PEDAS')) {
    return { skuCode: 'CANCIMEN-KP-75', brand: 'CANCIMEN' };
  }
  if (upper.includes('BATAGOR')) {
    return { skuCode: 'CANCIMEN-BK-75', brand: 'CANCIMEN' };
  }
  const codeMatch = productName.match(/\((\d+)\)/);
  const skuCode = codeMatch ? `IDM-${codeMatch[1]}` : productName.slice(0, 32).toUpperCase();
  return {
    skuCode,
    brand: upper.includes('MAKAROCIZ') ? 'MAKAROCIZ' : 'CANCIMEN',
  };
}

export function parseIndomaretSheet(
  ctx: WorkbookContext,
  sheetPath: string,
  fileName: string
): ParseResultPreview {
  const dailyMap = new Map<string, ParsedSellOutDaily>();
  const warnings: string[] = [];

  let colDate = -1;
  let colBranch = -1;
  let colProduct = -1;
  let colValEx = -1;
  let colQty = -1;
  let colPrice = -1;
  let colValInc = -1;
  let rawRowCount = 0;

  streamXlsxSheet(ctx, sheetPath, (_rowNum, row) => {
    rawRowCount++;
    if (colDate < 0) {
      for (let i = 0; i < row.length; i++) {
        const h = String(row[i] ?? '').trim().toUpperCase();
        if (h === 'DATE' || h === 'TANGGAL') colDate = i;
        else if (h === 'BRANCH' || h === 'DC') colBranch = i;
        else if (h === 'PRODUCT' || h === 'PRODUK') colProduct = i;
        else if (h === 'VALUE IDR') colValEx = i;
        else if (h === 'VALUE QTY' || h === 'QTY') colQty = i;
        else if (h === 'PL' || h === 'IDR') colPrice = i;
        else if (h === 'VALUE') colValInc = i;
      }
      return;
    }

    const saleDate = parseFlexibleDate(row[colDate]);
    if (!saleDate) return;

    const branch = String(row[colBranch] ?? '').trim();
    const productName = String(row[colProduct] ?? '').trim();
    if (!branch || !productName) return;

    const qty = Math.round(parseNumber(colQty >= 0 ? row[colQty] : 0));
    const valEx = parseNumber(colValEx >= 0 ? row[colValEx] : 0);
    let valInc = parseNumber(colValInc >= 0 ? row[colValInc] : 0);
    if (valInc === 0 && qty > 0 && colPrice >= 0) {
      valInc = qty * parseNumber(row[colPrice]);
    }
    if (valInc === 0 && valEx > 0) {
      valInc = Math.round(valEx * 1.11);
    }

    const { skuCode, brand } = mapIdmSku(productName);
    const key = `${saleDate}|${branch}|${skuCode}`;
    const existing = dailyMap.get(key);
    if (existing) {
      existing.qty_pcs += qty;
      existing.value_reported = Math.round((existing.value_reported + valInc) * 100) / 100;
      existing.value_ex_ppn = Math.round((existing.value_ex_ppn + valEx) * 100) / 100;
      existing.value_inc_ppn = Math.round((existing.value_inc_ppn + valInc) * 100) / 100;
    } else {
      dailyMap.set(key, {
        sale_date: saleDate,
        month_key: saleDate.slice(0, 7),
        channel: 'Indomaret',
        branch,
        sku_code: skuCode,
        product_name: productName,
        brand,
        qty_pcs: qty,
        value_reported: Math.round(valInc * 100) / 100,
        value_ex_ppn: Math.round(valEx * 100) / 100,
        value_inc_ppn: Math.round(valInc * 100) / 100,
      });
    }
  });

  const rows = Array.from(dailyMap.values());
  const dates = rows.map((r) => r.sale_date).sort();
  const totalReported = rows.reduce((a, r) => a + r.value_reported, 0);
  const totalQty = rows.reduce((a, r) => a + r.qty_pcs, 0);

  return {
    sourceKind: 'idm_sell_out',
    fileType: 'xlsx',
    fileName,
    periodStart: dates[0] ?? null,
    periodEnd: dates[dates.length - 1] ?? null,
    rawRowCount: Math.max(0, rawRowCount - 1),
    outputRowCount: rows.length,
    totalValueReported: Math.round(totalReported * 100) / 100,
    totalValueIncPpn: Math.round(totalReported * 100) / 100,
    totalQtyPcs: totalQty,
    uniqueCustomers: ['PT. INDOMARCO PRISMATAMA'],
    warnings,
    sellOutDaily: rows,
  };
}
