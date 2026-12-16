import { t } from '../i18n';

export interface NfeItem {
  code: string;
  description: string;
  qty: string;
  unit: string;
  unitPrice: string;
  totalPrice: string;
}

export interface NfeData {
  model: string;
  number: string;
  series: string;
  issueDate: string;
  operation: string;
  accessKey: string;
  issuerName: string;
  issuerFantasy: string;
  issuerDoc: string;
  issuerLocation: string;
  recipientName: string;
  recipientDoc: string;
  recipientLocation: string;
  totalValue: string;
  productsTotal: string;
  discount: string;
  freight: string;
  taxes: string;
  items: NfeItem[];
}

export function decodeXmlBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(256, bytes.length)));
  const encMatch = /encoding=["']([^"']+)["']/i.exec(head);
  const declared = encMatch?.[1]?.toLowerCase() ?? 'utf-8';
  const encoding = declared.includes('8859') || declared.includes('latin') ? 'iso-8859-1' : 'utf-8';
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

export function formatDocId(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length === 14) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }
  if (d.length === 11) {
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }
  return raw.trim();
}

export function formatBrl(raw: string): string {
  const num = Number(raw.replace(',', '.'));
  if (!Number.isFinite(num)) return raw || 'R$ 0,00';
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatAccessKey(raw: string): string {
  const clean = raw.replace(/^NFe/i, '').replace(/\D/g, '');
  if (!clean) return raw;
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

function formatDateIso(raw: string): string {
  if (!raw) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(raw.trim());
  if (!m) return raw;
  return m[4] ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

function findFirstTagContent(xml: string, tagName: string): string {
  const re = new RegExp(`<(?:[\\w-]+:)?${tagName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tagName}>`, 'i');
  const m = re.exec(xml);
  return m ? decodeXmlEntities(m[1].trim()) : '';
}

function findTagBlock(xml: string, tagName: string): string {
  const re = new RegExp(`<(?:[\\w-]+:)?${tagName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tagName}>`, 'i');
  const m = re.exec(xml);
  return m ? m[1] : '';
}

function findAllTagBlocks(xml: string, tagName: string): string[] {
  const re = new RegExp(`<(?:[\\w-]+:)?${tagName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tagName}>`, 'gi');
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    out.push(match[1]);
  }
  return out;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function parseNfeXml(xmlString: string): NfeData | null {
  if (!/<(?:[\w-]+:)?(infNFe|NFe|nfeProc)\b/i.test(xmlString)) {
    return null;
  }

  const ide = findTagBlock(xmlString, 'ide');
  const emit = findTagBlock(xmlString, 'emit');
  const dest = findTagBlock(xmlString, 'dest');
  const icmsTot = findTagBlock(xmlString, 'ICMSTot');

  const idAttrMatch = /<(?:[\w-]+:)?infNFe\b[^>]*\bId=["']([^"']+)["']/i.exec(xmlString);
  const chNFe = findFirstTagContent(xmlString, 'chNFe') || (idAttrMatch?.[1] ?? '');

  const detBlocks = findAllTagBlocks(xmlString, 'det');
  const items: NfeItem[] = detBlocks.map((det) => {
    const prod = findTagBlock(det, 'prod') || det;
    const qRaw = findFirstTagContent(prod, 'qCom');
    const qNum = Number(qRaw);
    return {
      code: findFirstTagContent(prod, 'cProd'),
      description: findFirstTagContent(prod, 'xProd'),
      qty: Number.isFinite(qNum) ? qNum.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : qRaw,
      unit: findFirstTagContent(prod, 'uCom'),
      unitPrice: formatBrl(findFirstTagContent(prod, 'vUnCom')),
      totalPrice: formatBrl(findFirstTagContent(prod, 'vProd'))
    };
  });

  const emitEnder = findTagBlock(emit, 'enderEmit');
  const destEnder = findTagBlock(dest, 'enderDest');

  const emitCity = findFirstTagContent(emitEnder, 'xMun');
  const emitUf = findFirstTagContent(emitEnder, 'UF');
  const destCity = findFirstTagContent(destEnder, 'xMun');
  const destUf = findFirstTagContent(destEnder, 'UF');

  const vTotTrib = findFirstTagContent(icmsTot, 'vTotTrib');
  const vIcms = findFirstTagContent(icmsTot, 'vICMS');

  return {
    model: findFirstTagContent(ide, 'mod') || '55',
    number: findFirstTagContent(ide, 'nNF'),
    series: findFirstTagContent(ide, 'serie'),
    issueDate: formatDateIso(findFirstTagContent(ide, 'dhEmi') || findFirstTagContent(ide, 'dEmi')),
    operation: findFirstTagContent(ide, 'natOp'),
    accessKey: formatAccessKey(chNFe),
    issuerName: findFirstTagContent(emit, 'xNome'),
    issuerFantasy: findFirstTagContent(emit, 'xFant'),
    issuerDoc: formatDocId(findFirstTagContent(emit, 'CNPJ') || findFirstTagContent(emit, 'CPF')),
    issuerLocation: emitCity ? `${emitCity}${emitUf ? ' / ' + emitUf : ''}` : emitUf,
    recipientName: findFirstTagContent(dest, 'xNome'),
    recipientDoc: formatDocId(findFirstTagContent(dest, 'CNPJ') || findFirstTagContent(dest, 'CPF')),
    recipientLocation: destCity ? `${destCity}${destUf ? ' / ' + destUf : ''}` : destUf,
    totalValue: formatBrl(findFirstTagContent(icmsTot, 'vNF')),
    productsTotal: formatBrl(findFirstTagContent(icmsTot, 'vProd')),
    discount: formatBrl(findFirstTagContent(icmsTot, 'vDesc') || '0'),
    freight: formatBrl(findFirstTagContent(icmsTot, 'vFrete') || '0'),
    taxes: formatBrl(vTotTrib || vIcms || '0'),
    items
  };
}

export function formatPrettyXml(xmlString: string): string {
  const cleaned = xmlString.replace(/>\s+</g, '><').trim();
  const tokens = cleaned.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
  let indent = 0;
  const out: string[] = [];

  for (const rawLine of tokens) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^<\//.test(line)) {
      indent = Math.max(0, indent - 1);
    }
    out.push('  '.repeat(indent) + line);
    if (/^<[^!?/][^>]*[^/]>$/.test(line) && !/<\/[^>]+>$/.test(line)) {
      indent++;
    }
  }
  return out.join('\n');
}

export function inspectXmlMetadata(buffer: ArrayBuffer): {
  isNfe: boolean;
  subtitle: string;
  excerpt: string;
} {
  const xml = decodeXmlBuffer(buffer);
  const nfe = parseNfeXml(xml);
  if (nfe) {
    const label = nfe.model === '65' ? 'NFC-e' : 'NF-e';
    const numPart = nfe.number ? `${label} nº ${nfe.number}` : label;
    return {
      isNfe: true,
      subtitle: `${numPart} · ${nfe.totalValue}`,
      excerpt: nfe.issuerFantasy || nfe.issuerName || nfe.operation
    };
  }

  const rootMatch = /<([a-zA-Z_][\w:.-]*)/.exec(xml.replace(/<\?[\s\S]*?\?>/, '').trim());
  const rootTag = rootMatch?.[1] ?? 'XML';
  return {
    isNfe: false,
    subtitle: `<${rootTag}>`,
    excerpt: xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90)
  };
}

export function renderXmlViewer(
  container: HTMLElement,
  buffer: ArrayBuffer,
  onCopyToast: (msg: string) => void
): { cleanup: () => void } {
  const xml = decodeXmlBuffer(buffer);
  const nfe = parseNfeXml(xml);
  let activeMode: 'summary' | 'tree' | 'raw' = nfe ? 'summary' : 'tree';
  let filterQuery = '';

  const shell = document.createElement('div');
  shell.className = 'doc-viewer-inner xml-viewer-inner';

  const toolbar = document.createElement('div');
  toolbar.className = 'doc-subbar';

  const tabs = document.createElement('div');
  tabs.className = 'segmented';

  const modes: Array<{ id: 'summary' | 'tree' | 'raw'; label: string }> = [];
  if (nfe) modes.push({ id: 'summary', label: t('nfeSummaryTab') });
  modes.push({ id: 'tree', label: t('xmlTreeTab') });
  modes.push({ id: 'raw', label: t('xmlRawTab') });

  const filterInput = document.createElement('input');
  filterInput.type = 'search';
  filterInput.className = 'doc-filter-input';
  filterInput.placeholder = t('xmlFilterPlaceholder');

  const contentArea = document.createElement('div');
  contentArea.className = 'xml-content-area';

  const renderMode = () => {
    tabs.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.xmlMode === activeMode);
    });
    filterInput.hidden = activeMode === 'summary';
    contentArea.innerHTML = '';

    if (activeMode === 'summary' && nfe) {
      contentArea.appendChild(buildNfeSummaryDom(nfe, onCopyToast));
    } else if (activeMode === 'tree') {
      contentArea.appendChild(buildXmlTreeDom(xml, filterQuery));
    } else {
      const pre = document.createElement('pre');
      pre.className = 'xml-raw-pre';
      const pretty = formatPrettyXml(xml);
      if (filterQuery.trim()) {
        const q = filterQuery.trim().toLowerCase();
        pre.textContent = pretty
          .split('\n')
          .filter((l) => l.toLowerCase().includes(q))
          .join('\n');
      } else {
        pre.textContent = pretty;
      }
      contentArea.appendChild(pre);
    }
  };

  for (const m of modes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.xmlMode = m.id;
    btn.textContent = m.label;
    btn.addEventListener('click', () => {
      activeMode = m.id;
      renderMode();
    });
    tabs.appendChild(btn);
  }

  filterInput.addEventListener('input', () => {
    filterQuery = filterInput.value;
    renderMode();
  });

  toolbar.append(tabs, filterInput);
  shell.append(toolbar, contentArea);
  container.innerHTML = '';
  container.appendChild(shell);
  renderMode();

  return {
    cleanup: () => {
      container.innerHTML = '';
    }
  };
}

function buildNfeSummaryDom(nfe: NfeData, onCopyToast: (msg: string) => void): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'nfe-summary';

  const hero = document.createElement('div');
  hero.className = 'nfe-hero-card';
  hero.innerHTML = `
    <div class="nfe-hero-top">
      <span class="nfe-badge">${nfe.model === '65' ? t('nfceBadge') : t('nfeBadge')}</span>
      <span class="nfe-date">${nfe.issueDate || ''}</span>
    </div>
    <div class="nfe-hero-main">
      <div>
        <span class="nfe-label">${t('nfeNumber')}</span>
        <strong>${nfe.number || '—'}${nfe.series ? ' · Série ' + nfe.series : ''}</strong>
      </div>
      <div class="nfe-total-box">
        <span class="nfe-label">${t('nfeTotalValue')}</span>
        <strong class="nfe-total-amount">${nfe.totalValue}</strong>
      </div>
    </div>
    ${nfe.operation ? `<div class="nfe-op"><span>${t('nfeOperation')}:</span> <strong></strong></div>` : ''}
  `;
  const opStrong = hero.querySelector('.nfe-op strong');
  if (opStrong) opStrong.textContent = nfe.operation;
  wrap.appendChild(hero);

  if (nfe.accessKey) {
    const keyCard = document.createElement('div');
    keyCard.className = 'nfe-key-card';
    const keyLabel = document.createElement('span');
    keyLabel.className = 'nfe-label';
    keyLabel.textContent = t('nfeAccessKey');

    const keyRow = document.createElement('div');
    keyRow.className = 'nfe-key-row';
    const code = document.createElement('code');
    code.textContent = nfe.accessKey;
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'secondary-btn small';
    copyBtn.textContent = t('nfeCopyKey');
    copyBtn.addEventListener('click', () => {
      const digits = nfe.accessKey.replace(/\s+/g, '');
      void navigator.clipboard?.writeText(digits).then(() => onCopyToast(t('nfeCopied')));
    });
    keyRow.append(code, copyBtn);
    keyCard.append(keyLabel, keyRow);
    wrap.appendChild(keyCard);
  }

  const parties = document.createElement('div');
  parties.className = 'nfe-parties-grid';

  const makeParty = (label: string, name: string, sub: string, doc: string, loc: string) => {
    const card = document.createElement('div');
    card.className = 'nfe-party-card';
    card.innerHTML = `<span class="nfe-label">${label}</span><strong></strong><p class="nfe-party-sub"></p><div class="nfe-party-meta"></div>`;
    card.querySelector('strong')!.textContent = name || t('nfeNotInformed');
    const subEl = card.querySelector('.nfe-party-sub')!;
    if (sub && sub !== name) subEl.textContent = sub;
    else subEl.remove();
    card.querySelector('.nfe-party-meta')!.textContent = [doc, loc].filter(Boolean).join(' · ');
    return card;
  };

  parties.append(
    makeParty(t('nfeIssuer'), nfe.issuerName, nfe.issuerFantasy, nfe.issuerDoc, nfe.issuerLocation),
    makeParty(t('nfeRecipient'), nfe.recipientName, '', nfe.recipientDoc, nfe.recipientLocation)
  );
  wrap.appendChild(parties);

  const totals = document.createElement('div');
  totals.className = 'nfe-totals-strip';
  const totalPairs: Array<[string, string]> = [
    [t('nfeProductsTotal'), nfe.productsTotal],
    [t('nfeDiscount'), nfe.discount],
    [t('nfeFreight'), nfe.freight],
    [t('nfeTaxes'), nfe.taxes]
  ];
  for (const [lbl, val] of totalPairs) {
    const cell = document.createElement('div');
    cell.className = 'nfe-total-cell';
    cell.innerHTML = `<span>${lbl}</span><strong>${val}</strong>`;
    totals.appendChild(cell);
  }
  wrap.appendChild(totals);

  if (nfe.items.length > 0) {
    const itemsSec = document.createElement('div');
    itemsSec.className = 'nfe-items-section';
    const heading = document.createElement('h3');
    heading.textContent = t('nfeItems', { count: nfe.items.length });
    itemsSec.appendChild(heading);

    const tableWrap = document.createElement('div');
    tableWrap.className = 'nfe-table-wrap';
    const table = document.createElement('table');
    table.className = 'nfe-items-table';
    table.innerHTML = `
      <thead>
        <tr>
          <th>${t('nfeProductDesc')}</th>
          <th class="num">${t('nfeQty')}</th>
          <th class="num">${t('nfeUnitPrice')}</th>
          <th class="num">${t('nfeItemTotal')}</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;
    const tbody = table.querySelector('tbody')!;
    for (const item of nfe.items) {
      const tr = document.createElement('tr');
      const tdDesc = document.createElement('td');
      tdDesc.innerHTML = `<div class="item-desc"></div>${item.code ? `<span class="item-code"></span>` : ''}`;
      tdDesc.querySelector('.item-desc')!.textContent = item.description;
      const codeEl = tdDesc.querySelector('.item-code');
      if (codeEl) codeEl.textContent = `#${item.code}`;

      const tdQty = document.createElement('td');
      tdQty.className = 'num';
      tdQty.textContent = `${item.qty} ${item.unit}`.trim();

      const tdUnit = document.createElement('td');
      tdUnit.className = 'num';
      tdUnit.textContent = item.unitPrice;

      const tdTot = document.createElement('td');
      tdTot.className = 'num strong';
      tdTot.textContent = item.totalPrice;

      tr.append(tdDesc, tdQty, tdUnit, tdTot);
      tbody.appendChild(tr);
    }
    tableWrap.appendChild(table);
    itemsSec.appendChild(tableWrap);
    wrap.appendChild(itemsSec);
  }

  return wrap;
}

function buildXmlTreeDom(xmlString: string, query: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'xml-tree-wrap';

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'application/xml');
  if (doc.querySelector('parsererror')) {
    const pre = document.createElement('pre');
    pre.className = 'xml-raw-pre';
    pre.textContent = formatPrettyXml(xmlString);
    wrap.appendChild(pre);
    return wrap;
  }

  const q = query.trim().toLowerCase();

  const buildNode = (el: Element): HTMLElement | null => {
    const childElements = Array.from(el.children);
    const ownText =
      childElements.length === 0 ? (el.textContent ?? '').replace(/\s+/g, ' ').trim() : '';

    if (childElements.length === 0) {
      const matches =
        !q ||
        el.tagName.toLowerCase().includes(q) ||
        ownText.toLowerCase().includes(q);
      if (!matches) return null;

      const leaf = document.createElement('div');
      leaf.className = 'xml-leaf-row';
      const tag = document.createElement('span');
      tag.className = 'xml-tag-name';
      tag.textContent = `<${el.tagName}>`;
      const val = document.createElement('span');
      val.className = 'xml-leaf-val';
      val.textContent = ownText || '—';
      leaf.append(tag, val);
      return leaf;
    }

    const childNodes = childElements
      .map((c) => buildNode(c))
      .filter((n): n is HTMLElement => n !== null);

    if (q && childNodes.length === 0 && !el.tagName.toLowerCase().includes(q)) {
      return null;
    }

    const details = document.createElement('details');
    details.className = 'xml-branch';
    details.open = true;
    const summary = document.createElement('summary');
    summary.textContent = `<${el.tagName}>`;
    details.appendChild(summary);
    const inner = document.createElement('div');
    inner.className = 'xml-branch-children';
    for (const cn of childNodes) inner.appendChild(cn);
    details.appendChild(inner);
    return details;
  };

  if (doc.documentElement) {
    const tree = buildNode(doc.documentElement);
    if (tree) wrap.appendChild(tree);
  }
  return wrap;
}
