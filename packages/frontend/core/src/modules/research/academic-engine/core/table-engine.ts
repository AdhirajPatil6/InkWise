import type { AcademicSection } from '../../types';
import { toRomanNumeral } from './heading-engine';
import type {
  AcademicFormatProfile,
  AcademicTableCellSpan,
  AcademicTableExtended,
} from './types';

function parseCsvLine(line: string, delimiter: string): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map(c => c.trim());
  }
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/** Parse pasted Excel TSV or CSV text into structured headers + rows. */
export function parseCsvOrTsvToTable(raw: string): {
  headers: string[];
  rows: string[][];
} {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { headers: ['Column 1', 'Column 2'], rows: [['', '']] };
  }
  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const parsed = lines.map(line => parseCsvLine(line, delimiter));
  const width = Math.max(...parsed.map(r => r.length), 1);
  const pad = (row: string[]) =>
    Array.from({ length: width }, (_, idx) => row[idx] ?? '');
  const headers = pad(parsed[0]);
  const rows =
    parsed.length > 1
      ? parsed.slice(1).map(pad)
      : [Array.from({ length: width }, () => '')];
  return { headers, rows };
}

export function addTableRow(
  table: AcademicTableExtended
): AcademicTableExtended {
  const colCount = Math.max(table.headers.length, 1);
  return {
    ...table,
    rows: [...table.rows, Array.from({ length: colCount }, () => '')],
  };
}

export function removeTableRow(
  table: AcademicTableExtended,
  rowIndex: number
): AcademicTableExtended {
  if (table.rows.length <= 1) return table;
  return {
    ...table,
    rows: table.rows.filter((_, idx) => idx !== rowIndex),
  };
}

export function addTableColumn(
  table: AcademicTableExtended,
  headerLabel?: string
): AcademicTableExtended {
  const nextHeaders = [
    ...table.headers,
    headerLabel || `Column ${table.headers.length + 1}`,
  ];
  return {
    ...table,
    headers: nextHeaders,
    rows: table.rows.map(r => [...r, '']),
  };
}

export function removeTableColumn(
  table: AcademicTableExtended,
  colIndex: number
): AcademicTableExtended {
  if (table.headers.length <= 1) return table;
  return {
    ...table,
    headers: table.headers.filter((_, idx) => idx !== colIndex),
    rows: table.rows.map(r => r.filter((_, idx) => idx !== colIndex)),
  };
}

export function mergeTableCells(
  table: AcademicTableExtended,
  span: AcademicTableCellSpan
): AcademicTableExtended {
  const existing = (table.mergedCells ?? []).filter(
    m => !(m.row === span.row && m.col === span.col)
  );
  return {
    ...table,
    mergedCells: [...existing, span],
  };
}

export function splitTableCell(
  table: AcademicTableExtended,
  row: number,
  col: number
): AcademicTableExtended {
  return {
    ...table,
    mergedCells: (table.mergedCells ?? []).filter(
      m => !(m.row === row && m.col === col)
    ),
  };
}

/** Re-number tables (1..N) and update in-text `Table I` / `Table 1` references. */
export function renumberTablesAndReferences(
  tables: AcademicTableExtended[],
  sections: AcademicSection[],
  abstractText = ''
): {
  tables: AcademicTableExtended[];
  sections: AcademicSection[];
  abstract: string;
} {
  const numMap = new Map<number, number>();
  const romanMap = new Map<string, number>();

  const nextTables = tables.map((tbl, idx) => {
    const nextNum = idx + 1;
    if (tbl.number !== nextNum) {
      numMap.set(tbl.number, nextNum);
      romanMap.set(toRomanNumeral(tbl.number).toUpperCase(), nextNum);
    }
    return { ...tbl, number: nextNum };
  });

  if (numMap.size === 0) {
    return { tables: nextTables, sections, abstract: abstractText };
  }

  const replaceTableRefs = (text: string): string =>
    text.replace(/\bTable\s+([IVXLCDM]+|\d+)\b/gi, (full, token: string) => {
      if (/^\d+$/.test(token)) {
        const updated = numMap.get(Number(token));
        return updated !== undefined ? `Table ${updated}` : full;
      }
      const updated = romanMap.get(token.toUpperCase());
      return updated !== undefined ? `Table ${toRomanNumeral(updated)}` : full;
    });

  return {
    tables: nextTables,
    sections: sections.map(s => ({ ...s, body: replaceTableRefs(s.body) })),
    abstract: replaceTableRefs(abstractText),
  };
}

export function isTableReferencedInText(
  tableNumber: number,
  sections: AcademicSection[],
  abstractText = ''
): boolean {
  const combined = `${abstractText}\n${sections.map(s => s.body).join('\n')}`;
  const roman = toRomanNumeral(tableNumber);
  const rx = new RegExp(`\\bTable\\s+(?:${tableNumber}|${roman})\\b`, 'i');
  return rx.test(combined);
}

export function formatTableReferencePhrase(
  tableNumber: number,
  profile: AcademicFormatProfile
): string {
  return profile.family === 'ieee'
    ? `Table ${toRomanNumeral(tableNumber)}`
    : `Table ${tableNumber}`;
}
