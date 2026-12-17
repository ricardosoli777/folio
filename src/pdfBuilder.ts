import type { ReflowBlock } from './types';

export interface PdfCoverImage {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
}

export function decodeJpegDataUrl(dataUrl: string): Uint8Array | null {
  const match = /^data:image\/jpe?g;base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) return null;

  let bytes: Uint8Array;
  try {
    if (typeof globalThis.atob !== 'function') {
      return null;
    }
    const bin = globalThis.atob(match[1]);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
  } catch {
    return null;
  }

  if (bytes.length <= 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  return bytes;
}

const WIN_ANSI_EXTRAS: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f
};

function normalizePdfText(raw: string): string {
  return raw
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB03/g, 'ffi')
    .replace(/\uFB04/g, 'ffl')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function encodeWinAnsiPdfLiteral(text: string): Uint8Array {
  const bytes: number[] = [0x28]; // '('
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    let b: number;
    if (code >= 0x20 && code <= 0xff) {
      b = code;
    } else if (code in WIN_ANSI_EXTRAS) {
      b = WIN_ANSI_EXTRAS[code];
    } else {
      b = 0x20;
    }
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      bytes.push(0x5c, b);
    } else {
      bytes.push(b);
    }
  }
  bytes.push(0x29); // ')'
  return new Uint8Array(bytes);
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function wrapLines(text: string, maxChars: number): string[] {
  const clean = normalizePdfText(text);
  if (!clean) return [];

  const words = clean.split(' ');
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    if (!line) {
      line = word;
    } else if (line.length + 1 + word.length <= maxChars) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

interface TextCmd {
  font: 'F1' | 'F2' | 'F3';
  size: number;
  x: number;
  y: number;
  text: string;
}

function buildContentStream(commands: TextCmd[]): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const cmd of commands) {
    parts.push(
      asciiBytes(`BT /${cmd.font} ${cmd.size} Tf 1 0 0 1 ${cmd.x} ${cmd.y} Tm 0.14 0.11 0.08 rg `),
      encodeWinAnsiPdfLiteral(cmd.text),
      asciiBytes(' Tj ET\n')
    );
  }
  return concatBytes(parts);
}

/**
 * Generates a clean multi-page A4 WinAnsi PDF preserving 1-to-1 source page breaks
 * while overflowing cleanly onto extra pages whenever a translated page grows longer.
 * Optionally embeds the source cover JPEG as Page 1 so it travels with the PDF file.
 */
export function buildTranslatedPdfFromPages(
  title: string,
  pagesBlocks: ReflowBlock[][],
  cover?: PdfCoverImage | null
): Uint8Array {
  const hasCover = Boolean(
    cover && cover.jpegBytes.length > 4 && cover.width > 0 && cover.height > 0
  );
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 64;
  const topY = 772;
  const bottomY = 66;

  const pages: TextCmd[][] = [];
  let current: TextCmd[] = [];
  let y = topY;

  const pushPage = () => {
    if (current.length > 0) {
      pages.push(current);
      current = [];
    }
    y = topY;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < bottomY) {
      pushPage();
    }
  };

  const titleLines = wrapLines(title, 42);
  for (const line of titleLines) {
    ensureSpace(24);
    current.push({ font: 'F2', size: 17, x: marginX, y, text: line });
    y -= 24;
  }
  if (titleLines.length > 0) {
    y -= 10;
  }

  const nonEmptyPages = pagesBlocks.filter((p) => p.some((b) => normalizePdfText(b.text).length > 0));

  for (let pageIdx = 0; pageIdx < nonEmptyPages.length; pageIdx++) {
    if (pageIdx > 0 && current.length > 0) {
      pushPage();
    }

    for (const block of nonEmptyPages[pageIdx]) {
      const clean = normalizePdfText(block.text);
      if (!clean) continue;

      if (block.kind === 'heading') {
        y -= 6;
        const lines = wrapLines(clean, 46);
        ensureSpace(Math.min(lines.length * 22 + 18, 120));
        for (const line of lines) {
          ensureSpace(22);
          current.push({ font: 'F2', size: 15.5, x: marginX, y, text: line });
          y -= 22;
        }
        y -= 8;
      } else if (block.kind === 'subheading') {
        y -= 4;
        const lines = wrapLines(clean, 54);
        ensureSpace(Math.min(lines.length * 19 + 14, 96));
        for (const line of lines) {
          ensureSpace(19);
          current.push({ font: 'F2', size: 13, x: marginX, y, text: line });
          y -= 19;
        }
        y -= 5;
      } else {
        const lines = wrapLines(clean, 64);
        for (const line of lines) {
          ensureSpace(18.5);
          current.push({ font: 'F1', size: 12.5, x: marginX, y, text: line });
          y -= 18.5;
        }
        y -= 9;
      }
    }
  }

  pushPage();
  if (pages.length === 0 && !hasCover) {
    pages.push([{ font: 'F1', size: 12.5, x: marginX, y: topY, text: title || 'Folio PT-BR' }]);
  }

  const objects: Uint8Array[] = [];
  const firstTextObjNum = hasCover ? 9 : 6;
  const pageCount = pages.length;
  const totalPageCount = pageCount + (hasCover ? 1 : 0);
  const textKidsRefs = pages.map((_, i) => `${firstTextObjNum + i * 2} 0 R`);
  const kidsRefs = (hasCover ? ['7 0 R', ...textKidsRefs] : textKidsRefs).join(' ');

  objects.push(asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));
  objects.push(
    asciiBytes(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${totalPageCount} >>\nendobj\n`)
  );
  objects.push(
    asciiBytes(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>\nendobj\n'
    )
  );
  objects.push(
    asciiBytes(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>\nendobj\n'
    )
  );
  objects.push(
    asciiBytes(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>\nendobj\n'
    )
  );

  if (hasCover && cover) {
    const coverPageW = pageWidth;
    const coverPageH = Math.max(
      420,
      Math.min(1100, Math.round(coverPageW * (cover.height / cover.width)))
    );
    const coverStream = asciiBytes(`q ${coverPageW} 0 0 ${coverPageH} 0 0 cm /Im1 Do Q\n`);

    objects.push(
      concatBytes([
        asciiBytes(
          `6 0 obj\n<< /Type /XObject /Subtype /Image /Width ${cover.width} /Height ${cover.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${cover.jpegBytes.length} >>\nstream\n`
        ),
        cover.jpegBytes,
        asciiBytes('\nendstream\nendobj\n')
      ])
    );
    objects.push(
      asciiBytes(
        `7 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${coverPageW} ${coverPageH}] /Resources << /XObject << /Im1 6 0 R >> >> /Contents 8 0 R >>\nendobj\n`
      )
    );
    objects.push(
      concatBytes([
        asciiBytes(`8 0 obj\n<< /Length ${coverStream.length} >>\nstream\n`),
        coverStream,
        asciiBytes('\nendstream\nendobj\n')
      ])
    );
  }

  const fontDict = '/F1 3 0 R /F2 4 0 R /F3 5 0 R';

  for (let i = 0; i < pageCount; i++) {
    const pageObjNum = firstTextObjNum + i * 2;
    const contentObjNum = firstTextObjNum + 1 + i * 2;
    const cmds = pages[i];
    cmds.push({
      font: 'F3',
      size: 9.5,
      x: Math.round(pageWidth / 2 - 12),
      y: 34,
      text: `${i + (hasCover ? 2 : 1)}`
    });
    const streamBytes = buildContentStream(cmds);

    objects.push(
      asciiBytes(
        `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << ${fontDict} >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
      )
    );
    objects.push(
      concatBytes([
        asciiBytes(`${contentObjNum} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`),
        streamBytes,
        asciiBytes('\nendstream\nendobj\n')
      ])
    );
  }

  const header = asciiBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const offsets: number[] = [0];
  let cursor = header.length;

  for (const obj of objects) {
    offsets.push(cursor);
    cursor += obj.length;
  }

  const totalObjs = objects.length + 1;
  const xrefLines = [`xref\n0 ${totalObjs}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  const trailer = asciiBytes(
    `${xrefLines.join('')}trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`
  );

  return concatBytes([header, ...objects, trailer]);
}

/**
 * Generates a flowing multi-page A4 WinAnsi PDF from flat ReflowBlock[] (e.g. Word docs).
 */
export function buildTranslatedPdf(
  title: string,
  blocks: ReflowBlock[],
  cover?: PdfCoverImage | null
): Uint8Array {
  return buildTranslatedPdfFromPages(title, [blocks], cover);
}

/**
 * Wraps a single JPEG image (such as a cropped page region) in a standalone 1-page PDF.
 */
export function buildSingleImagePdf(image: PdfCoverImage): Uint8Array {
  const longSide = Math.max(image.width, image.height);
  const targetLong = Math.max(240, Math.min(842, Math.round(longSide * 0.48)));
  const scale = targetLong / Math.max(1, longSide);
  const pageW = Math.max(72, Math.round(image.width * scale));
  const pageH = Math.max(72, Math.round(image.height * scale));
  const contentStream = asciiBytes(`q ${pageW} 0 0 ${pageH} 0 0 cm /Im1 Do Q\n`);

  const objects: Uint8Array[] = [
    asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'),
    asciiBytes('2 0 obj\n<< /Type /Pages /Kids [4 0 R] /Count 1 >>\nendobj\n'),
    concatBytes([
      asciiBytes(
        `3 0 obj\n<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpegBytes.length} >>\nstream\n`
      ),
      image.jpegBytes,
      asciiBytes('\nendstream\nendobj\n')
    ]),
    asciiBytes(
      `4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im1 3 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    ),
    concatBytes([
      asciiBytes(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n`),
      contentStream,
      asciiBytes('\nendstream\nendobj\n')
    ])
  ];

  const header = asciiBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const offsets: number[] = [0];
  let cursor = header.length;
  for (const obj of objects) {
    offsets.push(cursor);
    cursor += obj.length;
  }

  const totalObjs = objects.length + 1;
  const xrefLines = [`xref\n0 ${totalObjs}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  const trailer = asciiBytes(
    `${xrefLines.join('')}trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`
  );

  return concatBytes([header, ...objects, trailer]);
}
