import { ParseResultPreview, SourceKind } from '../types';
import { openXlsxMetadata, readSheetRows } from '../xlsx-stream';
import { parseAccurateInvoicesSheet, parseAccurateOrdersSheet } from './accurate';
import { parseAlfamartCsv, parseAlfamartXlsx } from './alfamart';
import { parseIndomaretSheet } from './indomaret';

export async function parseUploadedFile(
  file: { name: string; buffer: ArrayBuffer },
  overrideKind?: SourceKind
): Promise<ParseResultPreview> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.csv')) {
    const text = new TextDecoder('utf-8').decode(new Uint8Array(file.buffer));
    const firstLine = text.slice(0, 500).toLowerCase();
    if (
      overrideKind === 'alfa_sell_out' ||
      (firstLine.includes('periode') && firstLine.includes('kode_store') && firstLine.includes('branch'))
    ) {
      return parseAlfamartCsv(text, file.name);
    }
    throw new Error(
      'Format CSV belum dikenali. Saat ini CSV mendukung export B2B Alfamart (kolom periode;kode_store;store;branch;plu;descp;value).'
    );
  }

  if (!lowerName.endsWith('.xlsx')) {
    throw new Error('Format file harus .xlsx atau .csv.');
  }

  const ctx = openXlsxMetadata(new Uint8Array(file.buffer));
  const sheetNames = ctx.sheets.map((s) => s.name);

  if (overrideKind) {
    if (overrideKind === 'alfa_sell_out') return parseAlfamartXlsx(ctx, file.name);
    if (overrideKind === 'idm_sell_out') {
      const target = ctx.sheets.find((s) => s.name.toLowerCase() === 'data') ?? ctx.sheets[0];
      if (!target) throw new Error('Sheet data Indomaret tidak ditemukan.');
      return parseIndomaretSheet(ctx, target.path, file.name);
    }
    if (overrideKind === 'accurate_po') {
      const target =
        ctx.sheets.find((s) => /po perbulan|daftar pesanan/i.test(s.name)) ?? ctx.sheets[0];
      if (!target) throw new Error('Sheet PO Accurate tidak ditemukan.');
      return parseAccurateOrdersSheet(ctx, target.path, file.name);
    }
    if (overrideKind === 'accurate_invoice') {
      const target = ctx.sheets.find((s) => /faktur penjualan$/i.test(s.name)) ?? ctx.sheets[0];
      if (!target) throw new Error('Sheet Faktur Penjualan tidak ditemukan.');
      return parseAccurateInvoicesSheet(ctx, target.path, file.name);
    }
  }

  // Auto-detect based on sheet structure
  // 1. Check Alfamart B2B raw sheets (`periode`, `kode_store`, `branch`, `value`)
  for (const sheet of ctx.sheets) {
    const sample = readSheetRows(ctx, sheet.name, 3);
    const r0 = (sample[0] ?? []).map((c) => String(c ?? '').trim().toLowerCase());
    if (r0.includes('periode') && r0.includes('kode_store') && r0.includes('branch') && r0.includes('value')) {
      return parseAlfamartXlsx(ctx, file.name);
    }
  }

  // 2. Check Indomaret (`data` sheet with `DATE`, `BRANCH`, `PRODUCT`, `VALUE QTY`, `VALUE`)
  const idmCandidate = ctx.sheets.find((s) => s.name.toLowerCase() === 'data') ?? ctx.sheets[0];
  if (idmCandidate) {
    const sample = readSheetRows(ctx, idmCandidate.name, 5);
    const r0 = (sample[0] ?? []).map((c) => String(c ?? '').trim().toUpperCase());
    if (r0.includes('DATE') && r0.includes('BRANCH') && r0.includes('PRODUCT') && r0.includes('VALUE')) {
      return parseIndomaretSheet(ctx, idmCandidate.path, file.name);
    }
  }

  // 3. Check Accurate Invoices (`faktur penjualan`) vs Accurate Orders (`Daftar Pesanan Penjualan` / `PO PERBULAN`)
  const poSheet = ctx.sheets.find((s) => /po perbulan|daftar pesanan/i.test(s.name));
  if (poSheet) {
    return parseAccurateOrdersSheet(ctx, poSheet.path, file.name);
  }
  const invSheet = ctx.sheets.find((s) => /^faktur penjualan$/i.test(s.name));
  if (invSheet) {
    return parseAccurateInvoicesSheet(ctx, invSheet.path, file.name);
  }

  // 4. Generic Accurate check on first sheet
  if (ctx.sheets[0]) {
    const sample = readSheetRows(ctx, ctx.sheets[0].name, 15);
    const flatText = sample.flat().map((c) => String(c ?? '').toLowerCase()).join(' | ');
    if (flatText.includes('daftar pesanan penjualan') || flatText.includes('no. po')) {
      return parseAccurateOrdersSheet(ctx, ctx.sheets[0].path, file.name);
    }
    if (flatText.includes('faktur penjualan') || flatText.includes('inv/')) {
      return parseAccurateInvoicesSheet(ctx, ctx.sheets[0].path, file.name);
    }
  }

  throw new Error(
    `Format Excel tidak dikenali otomatis (Sheet: ${sheetNames.join(', ')}). Pilih jenis file secara manual di dropdown.`
  );
}
