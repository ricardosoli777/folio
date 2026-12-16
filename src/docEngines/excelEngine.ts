import * as XLSX from 'xlsx';
import { t } from '../i18n';

export interface ExcelMetaInfo {
  sheetNames: string[];
  subtitle: string;
  excerpt: string;
}

function readWorkbook(buffer: ArrayBuffer): XLSX.WorkBook {
  return XLSX.read(new Uint8Array(buffer.slice(0)), { type: 'array' });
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

export function inspectExcelMetadata(buffer: ArrayBuffer): ExcelMetaInfo {
  const wb = readWorkbook(buffer);
  const names = wb.SheetNames;
  const firstSheet = names[0] ? wb.Sheets[names[0]] : undefined;
  let excerpt = '';

  if (firstSheet) {
    const rows = XLSX.utils.sheet_to_json<string[]>(firstSheet, {
      header: 1,
      raw: false,
      defval: ''
    });
    const firstNonEmpty = rows.find((r) => r.some((cell) => String(cell).trim().length > 0));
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
      names.length === 1
        ? t('excelSingleSheet')
        : t('excelSheetCount', { count: names.length }),
    excerpt
  };
}

export function renderExcelViewer(
  container: HTMLElement,
  buffer: ArrayBuffer,
  initialSheetIndex: number,
  onSheetChange: (index: number) => void
): { cleanup: () => void } {
  const wb = readWorkbook(buffer);
  const names = wb.SheetNames;
  let activeIdx = Math.max(0, Math.min(names.length - 1, initialSheetIndex));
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
    const sheetName = names[activeIdx];
    const sheet = sheetName ? wb.Sheets[sheetName] : undefined;
    if (!sheet) {
      tableWrap.innerHTML = `<p class="empty-note">${t('excelEmptySheet')}</p>`;
      countBadge.textContent = '';
      return;
    }

    const allRows = XLSX.utils.sheet_to_json<string[]>(sheet, {
      header: 1,
      raw: false,
      defval: ''
    });

    const trimmedRows = allRows.filter((row) =>
      row.some((cell) => String(cell ?? '').trim() !== '')
    );

    if (trimmedRows.length === 0) {
      tableWrap.innerHTML = `<p class="empty-note">${t('excelEmptySheet')}</p>`;
      countBadge.textContent = '';
      return;
    }

    const maxCols = Math.max(
      1,
      ...trimmedRows.map((r) => r.length)
    );

    const q = filterText.trim().toLowerCase();
    const visibleRows = q
      ? trimmedRows.filter((row, idx) =>
          idx === 0 || row.some((c) => String(c ?? '').toLowerCase().includes(q))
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
