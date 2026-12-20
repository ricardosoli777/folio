import JSZip from 'jszip';
import { t } from '../i18n';

export interface ExcelMetaInfo {
  sheetNames: string[];
  subtitle: string;
  excerpt: string;
}

interface ParsedSheet {
  name: string;
  rows: string[][];
}

function colIndexToLetter(index: number): string {
  let n = index;
  let s = '';
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

function colRefToIndex(ref: string): number {
  const letters = ref.match(/^[A-Za-z]+/)?.[0]?.toUpperCase() ?? '';
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

/**
 * Pure RFC-4180-compatible CSV parser with UTF-8 BOM stripping and `;` vs `,` auto-detection.
 */
export function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '');
  if (!text.trim()) return [];

  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function normalizeZipPath(target: string): string {
  const cleaned = target.replace(/^\/+/, '');
  if (cleaned.startsWith('xl/')) return cleaned;
  return `xl/${cleaned.replace(/^\.\//, '')}`;
}

async function readXlsxSheets(buffer: ArrayBuffer): Promise<ParsedSheet[]> {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  // 1. Shared strings table (optional)
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = await ssFile.async('text');
    const ssDoc = parser.parseFromString(ssXml, 'application/xml');
    const siNodes = Array.from(ssDoc.getElementsByTagName('si'));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName('t'));
      sharedStrings.push(tNodes.map((n) => n.textContent ?? '').join(''));
    }
  }

  // 2. Relationships map (rId -> target path)
  const relMap = new Map<string, string>();
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');
  if (relsFile) {
    const relsXml = await relsFile.async('text');
    const relsDoc = parser.parseFromString(relsXml, 'application/xml');
    for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
      const id = rel.getAttribute('Id') ?? '';
      const target = rel.getAttribute('Target') ?? '';
      if (id && target) {
        relMap.set(id, normalizeZipPath(target));
      }
    }
  }

  // 3. Workbook sheet list
  const sheetRefs: Array<{ name: string; path: string }> = [];
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    const wbXml = await wbFile.async('text');
    const wbDoc = parser.parseFromString(wbXml, 'application/xml');
    const sheetEls = Array.from(wbDoc.getElementsByTagName('sheet'));
    sheetEls.forEach((el, idx) => {
      const name = el.getAttribute('name') || `Sheet${idx + 1}`;
      const rId =
        el.getAttribute('r:id') ||
        el.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id'
        ) ||
        '';
      const path = relMap.get(rId) || `xl/worksheets/sheet${idx + 1}.xml`;
      sheetRefs.push({ name, path });
    });
  }

  if (sheetRefs.length === 0) {
    const fallbackFiles = Object.keys(zip.files)
      .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
      .sort();
    fallbackFiles.forEach((path, idx) => {
      sheetRefs.push({ name: `Sheet${idx + 1}`, path });
    });
  }

  const sheets: ParsedSheet[] = [];
  for (const ref of sheetRefs) {
    const wsFile = zip.file(ref.path);
    if (!wsFile) {
      sheets.push({ name: ref.name, rows: [] });
      continue;
    }
    const wsXml = await wsFile.async('text');
    const wsDoc = parser.parseFromString(wsXml, 'application/xml');
    const rowEls = Array.from(wsDoc.getElementsByTagName('row'));
    const rows: string[][] = [];

    for (const rowEl of rowEls) {
      const cellEls = Array.from(rowEl.getElementsByTagName('c'));
      const rowArr: string[] = [];
      let fallbackCol = 0;

      for (const cEl of cellEls) {
        const cellRef = cEl.getAttribute('r') ?? '';
        const colIdx = cellRef ? colRefToIndex(cellRef) : fallbackCol;
        fallbackCol = colIdx + 1;

        const cellType = cEl.getAttribute('t') ?? '';
        let value = '';
        if (cellType === 's') {
          const idx = Number(cEl.getElementsByTagName('v')[0]?.textContent ?? '');
          value = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        } else if (cellType === 'inlineStr') {
          const isEl = cEl.getElementsByTagName('is')[0];
          if (isEl) {
            value = Array.from(isEl.getElementsByTagName('t'))
              .map((n) => n.textContent ?? '')
              .join('');
          }
        } else {
          value = cEl.getElementsByTagName('v')[0]?.textContent ?? '';
        }

        while (rowArr.length <= colIdx) rowArr.push('');
        rowArr[colIdx] = value;
      }

      rows.push(rowArr);
    }

    sheets.push({ name: ref.name, rows });
  }

  return sheets;
}

async function readSheets(buffer: ArrayBuffer): Promise<ParsedSheet[]> {
  const bytes = new Uint8Array(buffer);
  const isZip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    try {
      return await readXlsxSheets(buffer);
    } catch {
      return [{ name: 'Sheet1', rows: [] }];
    }
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  return [{ name: 'Sheet1', rows: parseCsvRows(text) }];
}

export async function inspectExcelMetadata(buffer: ArrayBuffer): Promise<ExcelMetaInfo> {
  const sheets = await readSheets(buffer);
  const names = sheets.map((s) => s.name);
  const firstSheet = sheets[0];
  let excerpt = '';

  if (firstSheet) {
    const firstNonEmpty = firstSheet.rows.find((r) =>
      r.some((cell) => String(cell).trim().length > 0)
    );
    if (firstNonEmpty) {
      excerpt = firstNonEmpty
        .map((c) => String(c).trim())
        .filter(Boolean)
        .slice(0, 4)
        .join(' · ')
        .slice(0, 95);
    }
  }

  return {
    sheetNames: names,
    subtitle:
      names.length <= 1
        ? t('excelSingleSheet')
        : t('excelSheetCount', { count: names.length }),
    excerpt
  };
}

export async function renderExcelViewer(
  container: HTMLElement,
  buffer: ArrayBuffer,
  initialSheetIndex: number,
  onSheetChange: (index: number) => void
): Promise<{ cleanup: () => void }> {
  const sheets = await readSheets(buffer);
  const names = sheets.map((s) => s.name);
  let activeIdx = Math.max(0, Math.min(Math.max(0, names.length - 1), initialSheetIndex));
  let filterText = '';

  const shell = document.createElement('div');
  shell.className = 'doc-viewer-inner excel-viewer-inner';

  const toolbar = document.createElement('div');
  toolbar.className = 'doc-subbar excel-subbar';

  const tabs = document.createElement('div');
  tabs.className = 'excel-sheet-tabs';

  const filterRow = document.createElement('div');
  filterRow.className = 'excel-filter-row';

  const filterInput = document.createElement('input');
  filterInput.type = 'search';
  filterInput.className = 'doc-filter-input';
  filterInput.placeholder = t('excelFilterPlaceholder');

  const countBadge = document.createElement('span');
  countBadge.className = 'excel-count-badge';

  filterRow.append(filterInput, countBadge);
  toolbar.append(tabs, filterRow);

  const tableWrap = document.createElement('div');
  tableWrap.className = 'excel-table-wrap';

  const renderSheet = () => {
    tabs.querySelectorAll<HTMLButtonElement>('.excel-tab-btn').forEach((btn, idx) => {
      btn.classList.toggle('active', idx === activeIdx);
    });

    tableWrap.innerHTML = '';
    const sheet = sheets[activeIdx];
    if (!sheet) {
      tableWrap.innerHTML = `<p class="empty-note">${t('excelEmptySheet')}</p>`;
      countBadge.textContent = '';
      return;
    }

    const trimmedRows = sheet.rows.filter((row) =>
      row.some((cell) => String(cell ?? '').trim() !== '')
    );

    if (trimmedRows.length === 0) {
      tableWrap.innerHTML = `<p class="empty-note">${t('excelEmptySheet')}</p>`;
      countBadge.textContent = '';
      return;
    }

    const maxCols = Math.max(1, ...trimmedRows.map((r) => r.length));

    const q = filterText.trim().toLowerCase();
    const visibleRows = q
      ? trimmedRows.filter(
          (row, idx) => idx === 0 || row.some((c) => String(c ?? '').toLowerCase().includes(q))
        )
      : trimmedRows;

    countBadge.textContent = t('excelRowsCount', {
      shown: visibleRows.length,
      total: trimmedRows.length
    });

    const table = document.createElement('table');
    table.className = 'excel-table';

    const thead = document.createElement('thead');
    const headTr = document.createElement('tr');
    const cornerTh = document.createElement('th');
    cornerTh.className = 'row-idx';
    cornerTh.textContent = '#';
    headTr.appendChild(cornerTh);

    for (let c = 0; c < maxCols; c++) {
      const th = document.createElement('th');
      th.textContent = colIndexToLetter(c);
      headTr.appendChild(th);
    }
    thead.appendChild(headTr);

    const tbody = document.createElement('tbody');
    const maxRenderRows = Math.min(visibleRows.length, 2000);
    for (let r = 0; r < maxRenderRows; r++) {
      const rowData = visibleRows[r];
      const tr = document.createElement('tr');
      if (r === 0) tr.className = 'excel-header-row';

      const idxTd = document.createElement('td');
      idxTd.className = 'row-idx';
      idxTd.textContent = String(r + 1);
      tr.appendChild(idxTd);

      for (let c = 0; c < maxCols; c++) {
        const val = String(rowData[c] ?? '');
        const td = document.createElement('td');
        if (/^-?[\d.,\sR$%]+$/.test(val.trim()) && /\d/.test(val)) {
          td.className = 'num';
        }
        td.textContent = val;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    tableWrap.appendChild(table);
  };

  names.forEach((name, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'excel-tab-btn';
    btn.textContent = name;
    btn.addEventListener('click', () => {
      activeIdx = idx;
      onSheetChange(idx);
      renderSheet();
    });
    tabs.appendChild(btn);
  });

  filterInput.addEventListener('input', () => {
    filterText = filterInput.value;
    renderSheet();
  });

  shell.append(toolbar, tableWrap);
  container.innerHTML = '';
  container.appendChild(shell);
  renderSheet();

  return {
    cleanup: () => {
      container.innerHTML = '';
    }
  };
}
