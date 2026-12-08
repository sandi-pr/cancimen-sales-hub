import { CellValue, excelSerialToDate, formatIsoDate } from '../xlsx-stream';

const MONTH_SHORT: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5,
  jun: 6, jul: 7, agu: 8, aug: 8, agt: 8,
  sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
};

export function parseFlexibleDate(val: CellValue): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : formatIsoDate(val);
  }
  if (typeof val === 'number') {
    if (val > 20000 && val < 80000) {
      return formatIsoDate(excelSerialToDate(val));
    }
    return null;
  }

  const s = String(val).trim();
  if (!s) return null;

  // Numeric Excel serial passed as string
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 20000 && n < 80000) {
      return formatIsoDate(excelSerialToDate(n));
    }
  }

  // YYYY-MM-DD (or ISO datetime)
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD-MMM-YY or DD-MMM-YYYY (e.g. 01-Nov-26)
  const dmyText = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})$/);
  if (dmyText) {
    const day = Number(dmyText[1]);
    const mon = MONTH_SHORT[dmyText[2].toLowerCase()];
    let yr = Number(dmyText[3]);
    if (yr < 100) yr += 2000;
    if (mon && day >= 1 && day <= 31) {
      return `${yr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyNum = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyNum) {
    const day = Number(dmyNum[1]);
    const mon = Number(dmyNum[2]);
    const yr = Number(dmyNum[3]);
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return `${yr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

export function parseNumber(val: CellValue): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || val === undefined) return 0;
  const s = String(val).trim().replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function weekBucketForDate(isoDate: string): {
  label: string;
  start: string;
  end: string;
} {
  const ym = isoDate.slice(0, 7);
  const day = Number(isoDate.slice(8, 10));
  const [y, m] = ym.split('-').map(Number);
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (day <= 7) return { label: `${ym}-W1`, start: `${ym}-01`, end: `${ym}-07` };
  if (day <= 14) return { label: `${ym}-W2`, start: `${ym}-08`, end: `${ym}-14` };
  if (day <= 21) return { label: `${ym}-W3`, start: `${ym}-15`, end: `${ym}-21` };
  if (day <= 28) return { label: `${ym}-W4`, start: `${ym}-22`, end: `${ym}-28` };
  return {
    label: `${ym}-W5`,
    start: `${ym}-29`,
    end: `${ym}-${String(lastDayOfMonth).padStart(2, '0')}`,
  };
}
