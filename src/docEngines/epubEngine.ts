import type { ReflowBlock } from '../types';

export interface EpubOutlineEntry {
  title: string;
  blockIndex: number;
}

export interface EpubExtractedDocument {
  title: string;
  author: string;
  coverDataUrl: string | null;
  blocks: ReflowBlock[];
  outline: EpubOutlineEntry[];
  excerpt: string;
}

function normalizeZipPath(baseDir: string, relPath: string): string {
  const cleanRel = relPath.split('#')[0].split('?')[0].trim();
  const decoded = (() => {
    try {
      return decodeURIComponent(cleanRel);
    } catch {
      return cleanRel;
    }
  })();

  const parts = (baseDir ? `${baseDir}/${decoded}` : decoded).replace(/\\/g, '/').split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function dirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function findZipEntry(
  files: Record<string, { async: (type: 'string' | 'uint8array') => Promise<unknown> }>,
  targetPath: string
) {
  if (files[targetPath]) return files[targetPath];
  const lower = targetPath.toLowerCase();
  for (const key of Object.keys(files)) {
    if (key.toLowerCase() === lower) return files[key];
  }
  return null;
}

function guessImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

async function scaleImageToCoverDataUrl(bytes: Uint8Array, mime: string): Promise<string | null> {
  try {
    const blob = new Blob([bytes.slice().buffer], { type: mime });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = url;
      });
      const maxW = 360;
      const ratio = img.width > 0 ? Math.min(1, maxW / img.width) : 1;
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#F5EFE3';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', 0.86);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function parseChapterBlocks(html: string): { blocks: ReflowBlock[]; headingTitle: string } {
  const parser = new DOMParser();
  let doc = parser.parseFromString(html, 'application/xhtml+xml');
  if (doc.querySelector('parsererror')) {
    doc = parser.parseFromString(html, 'text/html');
  }

  const body = doc.body ?? doc.documentElement;
  if (!body) return { blocks: [], headingTitle: '' };

  body.querySelectorAll('script, style, noscript, svg').forEach((el) => el.remove());

  const blocks: ReflowBlock[] = [];
  let headingTitle = '';

  const nodes = body.querySelectorAll('h1, h2, h3, h4, p, blockquote, li');
  for (const el of Array.from(nodes)) {
    // Skip nested paragraph inside blockquote if blockquote already emits leaf blocks
    if (el.tagName.toLowerCase() === 'blockquote' && el.querySelector('p')) {
      continue;
    }
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    const tag = el.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2') {
      if (!headingTitle) headingTitle = text.slice(0, 80);
      blocks.push({ kind: 'heading', text });
    } else if (tag === 'h3' || tag === 'h4') {
      if (!headingTitle) headingTitle = text.slice(0, 80);
      blocks.push({ kind: 'subheading', text });
    } else if (tag === 'li') {
      blocks.push({ kind: 'paragraph', text: `• ${text}` });
    } else {
      blocks.push({ kind: 'paragraph', text });
    }
  }

  if (blocks.length === 0) {
    const raw = (body.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (raw) {
      blocks.push({ kind: 'paragraph', text: raw });
    }
  }

  return { blocks, headingTitle };
}

export async function extractEpubDocument(buffer: ArrayBuffer): Promise<EpubExtractedDocument> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer.slice(0));
  const files = zip.files as unknown as Record<
    string,
    { async: (type: 'string' | 'uint8array') => Promise<unknown> }
  >;

  const containerEntry = findZipEntry(files, 'META-INF/container.xml');
  if (!containerEntry) {
    throw new Error('EPUB container.xml not found');
  }

  const containerXml = (await containerEntry.async('string')) as string;
  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const rootfile = containerDoc.querySelector('rootfile');
  const opfPath = rootfile?.getAttribute('full-path')?.trim() || '';
  if (!opfPath) {
    throw new Error('EPUB OPF path missing');
  }

  const opfEntry = findZipEntry(files, opfPath);
  if (!opfEntry) {
    throw new Error('EPUB OPF file missing');
  }

  const opfDir = dirname(opfPath);
  const opfXml = (await opfEntry.async('string')) as string;
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const getMetaText = (localName: string): string => {
    const els = Array.from(opfDoc.getElementsByTagNameNS('*', localName));
    for (const el of els) {
      const txt = el.textContent?.trim();
      if (txt) return txt;
    }
    const fallback = opfDoc.querySelector(localName);
    return fallback?.textContent?.trim() ?? '';
  };

  const title = getMetaText('title');
  const author = getMetaText('creator');

  const manifestItems = new Map<string, { href: string; mediaType: string; properties: string }>();
  let coverId = '';

  for (const meta of Array.from(opfDoc.querySelectorAll('meta'))) {
    if (meta.getAttribute('name')?.toLowerCase() === 'cover') {
      coverId = meta.getAttribute('content')?.trim() ?? '';
      break;
    }
  }

  let epub3CoverHref = '';
  for (const item of Array.from(opfDoc.querySelectorAll('manifest > item'))) {
    const id = item.getAttribute('id')?.trim() ?? '';
    const href = item.getAttribute('href')?.trim() ?? '';
    const mediaType = item.getAttribute('media-type')?.trim() ?? '';
    const properties = item.getAttribute('properties')?.trim() ?? '';
    if (id && href) {
      manifestItems.set(id, { href, mediaType, properties });
      if (properties.split(/\s+/).includes('cover-image') && !epub3CoverHref) {
        epub3CoverHref = href;
      }
    }
  }

  let coverDataUrl: string | null = null;
  const coverHref = epub3CoverHref || (coverId ? manifestItems.get(coverId)?.href ?? '' : '');
  if (coverHref) {
    const coverPath = normalizeZipPath(opfDir, coverHref);
    const coverEntry = findZipEntry(files, coverPath);
    if (coverEntry) {
      const coverBytes = (await coverEntry.async('uint8array')) as Uint8Array;
      const mime = guessImageMime(coverPath);
      coverDataUrl = await scaleImageToCoverDataUrl(coverBytes, mime);
    }
  }

  const spineIds: string[] = [];
  for (const itemref of Array.from(opfDoc.querySelectorAll('spine > itemref'))) {
    const idref = itemref.getAttribute('idref')?.trim();
    if (idref) spineIds.push(idref);
  }

  const allBlocks: ReflowBlock[] = [];
  const outline: EpubOutlineEntry[] = [];

  for (let i = 0; i < spineIds.length; i++) {
    const item = manifestItems.get(spineIds[i]);
    if (!item) continue;
    const lowerType = item.mediaType.toLowerCase();
    if (
      lowerType &&
      !lowerType.includes('xhtml') &&
      !lowerType.includes('html') &&
      !lowerType.includes('xml')
    ) {
      continue;
    }
    const chapterPath = normalizeZipPath(opfDir, item.href);
    const chapterEntry = findZipEntry(files, chapterPath);
    if (!chapterEntry) continue;

    const chapterHtml = (await chapterEntry.async('string')) as string;
    const { blocks, headingTitle } = parseChapterBlocks(chapterHtml);
    if (blocks.length === 0) continue;

    const startIndex = allBlocks.length;
    if (headingTitle) {
      outline.push({ title: headingTitle, blockIndex: startIndex });
    } else if (i === 0 && title) {
      outline.push({ title, blockIndex: startIndex });
    }
    allBlocks.push(...blocks);
  }

  if (allBlocks.length === 0) {
    throw new Error('EPUB has no readable chapters');
  }

  const excerptBlock = allBlocks.find((b) => b.kind === 'paragraph' && b.text.length > 40);
  const excerpt = excerptBlock ? excerptBlock.text.slice(0, 140) : '';

  return {
    title,
    author,
    coverDataUrl,
    blocks: allBlocks,
    outline,
    excerpt
  };
}
