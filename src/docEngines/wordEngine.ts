import mammoth from 'mammoth';
import { t } from '../i18n';
import type { ReflowBlock } from '../types';

export interface WordExtractResult {
  blocks: ReflowBlock[];
  subtitle: string;
  excerpt: string;
  estimatedPages: number;
}

export async function extractWordDocument(buffer: ArrayBuffer): Promise<WordExtractResult> {
  const result = await mammoth.convertToHtml({ arrayBuffer: buffer.slice(0) });
  const parser = new DOMParser();
  const doc = parser.parseFromString(result.value, 'text/html');

  const blocks: ReflowBlock[] = [];

  const pushText = (kind: ReflowBlock['kind'], text: string) => {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (cleaned) {
      blocks.push({ kind, text: cleaned });
    }
  };

  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'h1' || tag === 'h2') {
        pushText('heading', child.textContent ?? '');
      } else if (tag === 'h3' || tag === 'h4' || tag === 'h5') {
        pushText('subheading', child.textContent ?? '');
      } else if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(child.querySelectorAll(':scope > li'));
        items.forEach((li, idx) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
          pushText('paragraph', prefix + (li.textContent ?? ''));
        });
      } else if (tag === 'table') {
        const rows = Array.from(child.querySelectorAll('tr'));
        for (const tr of rows) {
          const cells = Array.from(tr.querySelectorAll('th, td'))
            .map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          if (cells.length > 0) {
            pushText('paragraph', cells.join('  ·  '));
          }
        }
      } else if (tag === 'p' || tag === 'blockquote' || tag === 'pre') {
        pushText('paragraph', child.textContent ?? '');
      } else {
        walk(child);
      }
    }
  };

  if (doc.body) {
    walk(doc.body);
  }

  if (blocks.length === 0) {
    const raw = (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (raw) {
      pushText('paragraph', raw);
    }
  }

  const totalChars = blocks.reduce((acc, b) => acc + b.text.length, 0);
  const estimatedPages = Math.max(1, Math.ceil(totalChars / 1350));
  const excerpt =
    blocks.find((b) => b.kind === 'paragraph')?.text.slice(0, 110) ??
    blocks[0]?.text.slice(0, 110) ??
    '';

  return {
    blocks,
    subtitle: t('wordDocSubtitle'),
    excerpt,
    estimatedPages
  };
}
