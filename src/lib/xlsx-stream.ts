import { unzipSync, Unzip, UnzipInflate } from 'fflate';
import { SaxesParser } from 'saxes';

export type CellValue = string | number | boolean | Date | null;

export interface SheetInfo {
  name: string;
  path: string;
}

const BUILTIN_DATE_NUMFMT_IDS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57,
]);

export function colRefToIndex(ref: string): number {
  let idx = 0;
  for (let i = 0; i < ref.length; i++) {
    const code = ref.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      idx = idx * 26 + (code - 64);
    } else if (code >= 97 && code <= 122) {
      idx = idx * 26 + (code - 96);
    } else {
      break;
    }
  }
  return idx - 1;
}

export function excelSerialToDate(serial: number): Date {
  // Excel 1900 epoch (with leap year bug offset = 1899-12-30)
  const utcDays = Math.floor(serial);
  const ms = Date.UTC(1899, 11, 30) + utcDays * 86400000;
  return new Date(ms);
}

export function formatIsoDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isDateFormatCode(code: string): boolean {
  const cleaned = code.replace(/\[[^\]]*\]/g, '').replace(/"[^"]*"/g, '');
  return /[ymdhs]/i.test(cleaned) && !/^[@0#.,%E+\-/\s()]+$/.test(cleaned);
}

function parseStylesDateIndices(stylesXml: string): Set<number> {
  const dateStyleIndices = new Set<number>();
  const customDateFmtIds = new Set<number>();

  const parser = new SaxesParser();
  let inCellXfs = false;
  let xfIndex = 0;

  parser.on('opentag', (tag) => {
    if (tag.name === 'numFmt') {
      const id = Number(tag.attributes.numFmtId);
      const code = String(tag.attributes.formatCode ?? '');
      if (!Number.isNaN(id) && isDateFormatCode(code)) {
        customDateFmtIds.add(id);
      }
    } else if (tag.name === 'cellXfs') {
      inCellXfs = true;
      xfIndex = 0;
    } else if (inCellXfs && tag.name === 'xf') {
      const numFmtId = Number(tag.attributes.numFmtId ?? 0);
      if (BUILTIN_DATE_NUMFMT_IDS.has(numFmtId) || customDateFmtIds.has(numFmtId)) {
        dateStyleIndices.add(xfIndex);
      }
      xfIndex++;
    }
  });

  parser.on('closetag', (tag) => {
    if (tag.name === 'cellXfs') {
      inCellXfs = false;
    }
  });

  parser.write(stylesXml).close();
  return dateStyleIndices;
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const parser = new SaxesParser();
  let inSi = false;
  let inText = false;
  let inPhonetic = false;
  let buf = '';

  parser.on('opentag', (tag) => {
    if (tag.name === 'si') {
      inSi = true;
      buf = '';
    } else if (inSi && tag.name === 'rPh') {
      inPhonetic = true;
    } else if (inSi && !inPhonetic && tag.name === 't') {
      inText = true;
    }
  });

  parser.on('text', (txt) => {
    if (inSi && inText && !inPhonetic) {
      buf += txt;
    }
  });

  parser.on('closetag', (tag) => {
    if (tag.name === 't') {
      inText = false;
    } else if (tag.name === 'rPh') {
      inPhonetic = false;
    } else if (tag.name === 'si') {
      inSi = false;
      strings.push(buf);
    }
  });

  parser.write(xml).close();
  return strings;
}

function parseWorkbookSheets(workbookXml: string, relsXml: string): SheetInfo[] {
  const relMap = new Map<string, string>();
  const relParser = new SaxesParser();
  relParser.on('opentag', (tag) => {
    if (tag.name === 'Relationship') {
      const id = String(tag.attributes.Id ?? '');
      let target = String(tag.attributes.Target ?? '');
      target = target.replace(/^\/+/, '');
      if (!target.startsWith('xl/')) {
        target = `xl/${target}`;
      }
      relMap.set(id, target);
    }
  });
  relParser.write(relsXml).close();

  const sheets: SheetInfo[] = [];
  const wbParser = new SaxesParser();
  wbParser.on('opentag', (tag) => {
    if (tag.name === 'sheet') {
      const name = String(tag.attributes.name ?? '');
      const rid = String(tag.attributes['r:id'] ?? '');
      const path = relMap.get(rid);
      if (name && path) {
        sheets.push({ name, path });
      }
    }
  });
  wbParser.write(workbookXml).close();
  return sheets;
}

export interface WorkbookContext {
  zipBytes: Uint8Array;
  sheets: SheetInfo[];
  sharedStrings: string[];
  dateStyleIndices: Set<number>;
}

export function openXlsxMetadata(zipBytes: Uint8Array): WorkbookContext {
  const metaFiles = new Set([
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/styles.xml',
    'xl/sharedStrings.xml',
  ]);
  const extracted = unzipSync(zipBytes, {
    filter: (file) => metaFiles.has(file.name),
  });

  const dec = new TextDecoder('utf-8');
  const wbXml = extracted['xl/workbook.xml'] ? dec.decode(extracted['xl/workbook.xml']) : '';
  const relsXml = extracted['xl/_rels/workbook.xml.rels']
    ? dec.decode(extracted['xl/_rels/workbook.xml.rels'])
    : '';
  const stylesXml = extracted['xl/styles.xml'] ? dec.decode(extracted['xl/styles.xml']) : '';
  const ssXml = extracted['xl/sharedStrings.xml']
    ? dec.decode(extracted['xl/sharedStrings.xml'])
    : '';

  const sheets = wbXml && relsXml ? parseWorkbookSheets(wbXml, relsXml) : [];
  const dateStyleIndices = stylesXml ? parseStylesDateIndices(stylesXml) : new Set<number>();
  const sharedStrings = ssXml ? parseSharedStrings(ssXml) : [];

  return { zipBytes, sheets, sharedStrings, dateStyleIndices };
}

export function streamXlsxSheet(
  ctx: WorkbookContext,
  sheetPath: string,
  onRow: (rowNumber: number, rowValues: CellValue[]) => void,
  options?: { maxRows?: number }
): void {
  const { sharedStrings, dateStyleIndices } = ctx;
  const maxRows = options?.maxRows ?? Infinity;

  const parser = new SaxesParser();
  const decoder = new TextDecoder('utf-8');

  let currentRowNum = 0;
  let currentRow: CellValue[] = [];
  let inCell = false;
  let cellColIdx = -1;
  let cellType = 'n';
  let cellStyleIdx = 0;
  let inValue = false;
  let inInlineStr = false;
  let inText = false;
  let valBuf = '';
  let stopped = false;

  parser.on('opentag', (tag) => {
    if (stopped) return;
    if (tag.name === 'row') {
      const rAttr = Number(tag.attributes.r ?? 0);
      currentRowNum = rAttr > 0 ? rAttr : currentRowNum + 1;
      currentRow = [];
    } else if (tag.name === 'c') {
      inCell = true;
      const ref = String(tag.attributes.r ?? '');
      cellColIdx = ref ? colRefToIndex(ref) : currentRow.length;
      cellType = String(tag.attributes.t ?? 'n');
      cellStyleIdx = Number(tag.attributes.s ?? 0);
      valBuf = '';
    } else if (inCell && tag.name === 'v') {
      inValue = true;
      valBuf = '';
    } else if (inCell && tag.name === 'is') {
      inInlineStr = true;
      valBuf = '';
    } else if (inInlineStr && tag.name === 't') {
      inText = true;
    }
  });

  parser.on('text', (txt) => {
    if (stopped) return;
    if (inValue || (inInlineStr && inText)) {
      valBuf += txt;
    }
  });

  parser.on('closetag', (tag) => {
    if (stopped) return;
    if (tag.name === 'v') {
      inValue = false;
    } else if (tag.name === 't') {
      inText = false;
    } else if (tag.name === 'is') {
      inInlineStr = false;
    } else if (tag.name === 'c') {
      inCell = false;
      let parsed: CellValue = null;
      if (cellType === 's') {
        const idx = Number(valBuf);
        parsed = Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : valBuf;
      } else if (cellType === 'inlineStr' || cellType === 'str' || cellType === 'e') {
        parsed = valBuf;
      } else if (cellType === 'b') {
        parsed = valBuf === '1';
      } else if (valBuf !== '') {
        const num = Number(valBuf);
        if (Number.isFinite(num)) {
          if (dateStyleIndices.has(cellStyleIdx) && num > 20000 && num < 80000) {
            parsed = excelSerialToDate(num);
          } else {
            parsed = num;
          }
        } else {
          parsed = valBuf;
        }
      }
      if (cellColIdx >= 0) {
        currentRow[cellColIdx] = parsed;
      }
    } else if (tag.name === 'row') {
      if (currentRowNum <= maxRows) {
        onRow(currentRowNum, currentRow);
      } else {
        stopped = true;
      }
    }
  });

  const unzipper = new Unzip();
  unzipper.register(UnzipInflate);
  unzipper.onfile = (file) => {
    if (file.name !== sheetPath) return;
    file.ondata = (err, chunk, final) => {
      if (err) throw err;
      if (stopped) return;
      const text = decoder.decode(chunk, { stream: !final });
      if (text) {
        parser.write(text);
      }
      if (final) {
        parser.close();
      }
    };
    file.start();
  };

  // Push zipBytes in 2MB slices so even massive zips decompress smoothly
  const SLICE = 2 * 1024 * 1024;
  for (let offset = 0; offset < ctx.zipBytes.length; offset += SLICE) {
    if (stopped) break;
    const end = Math.min(offset + SLICE, ctx.zipBytes.length);
    const isFinal = end === ctx.zipBytes.length;
    unzipper.push(ctx.zipBytes.subarray(offset, end), isFinal);
  }
}

export function readSheetRows(
  ctx: WorkbookContext,
  sheetName: string,
  maxRows = 100
): CellValue[][] {
  const sheet = ctx.sheets.find((s) => s.name === sheetName);
  if (!sheet) return [];
  const rows: CellValue[][] = [];
  streamXlsxSheet(
    ctx,
    sheet.path,
    (_rowNum, rowValues) => {
      rows.push(rowValues);
    },
    { maxRows }
  );
  return rows;
}
