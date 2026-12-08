import Papa from 'papaparse';
import { CellValue, WorkbookContext, readSheetRows, streamXlsxSheet } from '../xlsx-stream';
import {
  ParseResultPreview,
  ParsedAlfaJtdJtj,
  ParsedSellOutDaily,
} from '../types';
import { parseFlexibleDate, parseNumber, weekBucketForDate } from './date-utils';

const ALFA_PLU_CATALOG: Record<
  string,
  { skuCode: string; brand: 'CANCIMEN' | 'MAKAROCIZ'; name: string; price: number }
> = {
  '461140': {
    skuCode: 'MAKAROCIZ-CM-90',
    brand: 'MAKAROCIZ',
    name: 'RTE Makarociz Cheezymelt Cup 90g',
    price: 15000,
  },
  '466919': {
    skuCode: 'CANCIMEN-BK-75',
    brand: 'CANCIMEN',
    name: 'RTE Cancimen Batagor Kuah Cup 75g',
    price: 19500,
  },
  '466920': {
    skuCode: 'CANCIMEN-CP-75',
    brand: 'CANCIMEN',
    name: 'RTE Cancimen Cuanki Pedas Cup 75g',
    price: 19500,
  },
};

function resolveAlfaPlu(pluRaw: CellValue, descpRaw: CellValue) {
  const pluStr =
    typeof pluRaw === 'number'
      ? String(Math.trunc(pluRaw))
      : String(pluRaw ?? '').trim().replace(/\.0$/, '');
  const known = ALFA_PLU_CATALOG[pluStr];
  if (known) return { plu: pluStr, ...known };

  const desc = String(descpRaw ?? '').trim();
  const upper = desc.toUpperCase();
  const brand: 'CANCIMEN' | 'MAKAROCIZ' = upper.includes('MAKAROCIZ')
    ? 'MAKAROCIZ'
    : 'CANCIMEN';
  return {
    plu: pluStr || 'UNKNOWN',
    skuCode: pluStr ? `ALFA-${pluStr}` : desc.slice(0, 24).toUpperCase(),
    brand,
    name: desc || `Alfamart PLU ${pluStr}`,
    price: brand === 'MAKAROCIZ' ? 15000 : 19500,
  };
}

class AlfaAggregator {
  rawRowCount = 0;
  nonZeroRowCount = 0;
  negativeRowCount = 0;
  dailyMap = new Map<
    string,
    {
      sale_date: string;
      branch: string;
      sku_code: string;
      product_name: string;
      brand: string;
      price: number;
      value_reported: number;
    }
  >();

  jtdBucket = new Map<
    string,
    {
      period_type: 'weekly' | 'monthly';
      period_label: string;
      period_start: string;
      period_end: string;
      product_group: string;
      branch: string;
      allStores: Set<string>;
      soldStores: Set<string>;
      totalValue: number;
    }
  >();

  private addToJtd(
    ptype: 'weekly' | 'monthly',
    plbl: string,
    pstart: string,
    pend: string,
    pgroup: string,
    branch: string,
    kodeStore: string,
    value: number
  ) {
    const key = `${ptype}|${plbl}|${pgroup}|${branch}`;
    let entry = this.jtdBucket.get(key);
    if (!entry) {
      entry = {
        period_type: ptype,
        period_label: plbl,
        period_start: pstart,
        period_end: pend,
        product_group: pgroup,
        branch,
        allStores: new Set<string>(),
        soldStores: new Set<string>(),
        totalValue: 0,
      };
      this.jtdBucket.set(key, entry);
    }
    entry.allStores.add(kodeStore);
    if (value > 0) entry.soldStores.add(kodeStore);
    entry.totalValue += value;
  }

  ingest(
    periodeRaw: CellValue,
    kodeStoreRaw: CellValue,
    branchRaw: CellValue,
    pluRaw: CellValue,
    descpRaw: CellValue,
    valueRaw: CellValue
  ) {
    this.rawRowCount++;
    const saleDate = parseFlexibleDate(periodeRaw);
    const branch = String(branchRaw ?? '').trim();
    if (!saleDate || !branch) return;

    const val = parseNumber(valueRaw);
    if (val > 0) this.nonZeroRowCount++;
    else if (val < 0) this.negativeRowCount++;

    const info = resolveAlfaPlu(pluRaw, descpRaw);
    const dKey = `${saleDate}|${branch}|${info.skuCode}`;
    let dEntry = this.dailyMap.get(dKey);
    if (!dEntry) {
      dEntry = {
        sale_date: saleDate,
        branch,
        sku_code: info.skuCode,
        product_name: info.name,
        brand: info.brand,
        price: info.price,
        value_reported: 0,
      };
      this.dailyMap.set(dKey, dEntry);
    }
    dEntry.value_reported += val;

    const kodeStore = String(kodeStoreRaw ?? '').trim();
    if (kodeStore) {
      const ym = saleDate.slice(0, 7);
      const [y, m] = ym.split('-').map(Number);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const mStart = `${ym}-01`;
      const mEnd = `${ym}-${String(lastDay).padStart(2, '0')}`;
      const wk = weekBucketForDate(saleDate);

      this.addToJtd('monthly', ym, mStart, mEnd, info.brand, branch, kodeStore, val);
      this.addToJtd('monthly', ym, mStart, mEnd, info.plu, branch, kodeStore, val);
      this.addToJtd('weekly', wk.label, wk.start, wk.end, info.brand, branch, kodeStore, val);
      this.addToJtd('weekly', wk.label, wk.start, wk.end, info.plu, branch, kodeStore, val);
    }
  }

  buildPreview(fileName: string, fileType: 'csv' | 'xlsx', extraWarnings: string[] = []): ParseResultPreview {
    const sellOutDaily: ParsedSellOutDaily[] = [];
    let totalReported = 0;
    let totalInc = 0;
    let totalQty = 0;
    const dateSet = new Set<string>();

    for (const d of this.dailyMap.values()) {
      const valRep = Math.round(d.value_reported * 100) / 100;
      const isBatam = d.branch.toUpperCase().includes('BATAM');
      const valInc = Math.round((isBatam ? valRep : valRep * 1.11) * 100) / 100;
      const qtyEst = d.price > 0 ? Math.round(valInc / d.price) : 0;

      totalReported += valRep;
      totalInc += valInc;
      totalQty += qtyEst;
      dateSet.add(d.sale_date);

      sellOutDaily.push({
        sale_date: d.sale_date,
        month_key: d.sale_date.slice(0, 7),
        channel: 'Alfamart',
        branch: d.branch,
        sku_code: d.sku_code,
        product_name: d.product_name,
        brand: d.brand,
        qty_pcs: qtyEst,
        value_reported: valRep,
        value_ex_ppn: valRep,
        value_inc_ppn: valInc,
      });
    }

    const alfaJtdJtj: ParsedAlfaJtdJtj[] = [];
    for (const b of this.jtdBucket.values()) {
      alfaJtdJtj.push({
        period_type: b.period_type,
        period_label: b.period_label,
        period_start: b.period_start,
        period_end: b.period_end,
        product_group: b.product_group,
        branch: b.branch,
        jtd_count: b.allStores.size,
        jtj_count: b.soldStores.size,
        total_value_reported: Math.round(b.totalValue * 100) / 100,
      });
    }

    const dates = Array.from(dateSet).sort();
    const warnings = [...extraWarnings];
    const zeroRows = this.rawRowCount - this.nonZeroRowCount - this.negativeRowCount;
    warnings.push(
      `Diproses ${this.rawRowCount.toLocaleString('id-ID')} baris (${this.nonZeroRowCount.toLocaleString('id-ID')} transaksi > 0, ${this.negativeRowCount} retur/negatif, ${zeroRows.toLocaleString('id-ID')} baris nol diringkas ke JTD).`
    );

    return {
      sourceKind: 'alfa_sell_out',
      fileType,
      fileName,
      periodStart: dates[0] ?? null,
      periodEnd: dates[dates.length - 1] ?? null,
      rawRowCount: this.rawRowCount,
      outputRowCount: sellOutDaily.length,
      totalValueReported: Math.round(totalReported * 100) / 100,
      totalValueIncPpn: Math.round(totalInc * 100) / 100,
      totalQtyPcs: totalQty,
      uniqueCustomers: ['PT. SUMBER ALFARIA TRIJAYA, Tbk'],
      warnings,
      sellOutDaily,
      alfaJtdJtj,
    };
  }
}

function findAlfaColumns(headerRow: CellValue[]) {
  let cPer = -1;
  let cKode = -1;
  let cBranch = -1;
  let cPlu = -1;
  let cDescp = -1;
  let cVal = -1;
  for (let i = 0; i < headerRow.length; i++) {
    const h = String(headerRow[i] ?? '').trim().toLowerCase();
    if (h === 'periode') cPer = i;
    else if (h === 'kode_store') cKode = i;
    else if (h === 'branch') cBranch = i;
    else if (h === 'plu') cPlu = i;
    else if (h === 'descp') cDescp = i;
    else if (h === 'value') cVal = i;
  }
  if (cPer >= 0 && cBranch >= 0 && cVal >= 0) {
    return { cPer, cKode, cBranch, cPlu, cDescp, cVal };
  }
  return null;
}

export function parseAlfamartCsv(csvText: string, fileName: string): Promise<ParseResultPreview> {
  return new Promise((resolve, reject) => {
    const agg = new AlfaAggregator();
    let cols: ReturnType<typeof findAlfaColumns> = null;

    Papa.parse<string[]>(csvText, {
      delimiter: '', // auto-detect ';' or ','
      skipEmptyLines: true,
      chunkSize: 1024 * 512,
      chunk: (results: Papa.ParseResult<string[]>) => {
        for (const row of results.data) {
          if (!cols) {
            cols = findAlfaColumns(row);
            continue;
          }
          agg.ingest(
            row[cols.cPer] ?? null,
            cols.cKode >= 0 ? row[cols.cKode] ?? null : null,
            row[cols.cBranch] ?? null,
            cols.cPlu >= 0 ? row[cols.cPlu] ?? null : null,
            cols.cDescp >= 0 ? row[cols.cDescp] ?? null : null,
            row[cols.cVal] ?? null
          );
        }
      },
      complete: () => {
        resolve(agg.buildPreview(fileName, 'csv'));
      },
      error: (err: Error) => {
        reject(err);
      },
    });
  });
}

export function parseAlfamartXlsx(ctx: WorkbookContext, fileName: string): ParseResultPreview {
  const agg = new AlfaAggregator();
  const parsedSheets: string[] = [];

  for (const sheet of ctx.sheets) {
    const sample = readSheetRows(ctx, sheet.name, 5);
    if (sample.length === 0) continue;
    // Only match exact raw B2B data sheets (row 1 header `periode`, `kode_store`, `branch`, `value`)
    const cols = findAlfaColumns(sample[0]);
    if (!cols) continue;

    parsedSheets.push(sheet.name);
    let isFirst = true;
    streamXlsxSheet(ctx, sheet.path, (_rowNum, row) => {
      if (isFirst) {
        isFirst = false;
        return;
      }
      agg.ingest(
        row[cols.cPer] ?? null,
        cols.cKode >= 0 ? row[cols.cKode] ?? null : null,
        row[cols.cBranch] ?? null,
        cols.cPlu >= 0 ? row[cols.cPlu] ?? null : null,
        cols.cDescp >= 0 ? row[cols.cDescp] ?? null : null,
        row[cols.cVal] ?? null
      );
    });
  }

  return agg.buildPreview(fileName, 'xlsx', [
    `Sheet data B2B Alfamart yang dibaca: ${parsedSheets.join(', ') || '(tidak ada)'}.`,
  ]);
}
