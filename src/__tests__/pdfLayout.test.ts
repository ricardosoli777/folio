import { describe, expect, it } from 'vitest';
import {
  analyzeTextLayoutMetrics,
  buildReflowBlocksFromItems,
  shouldRenderPageVisually,
  type RawTextItem
} from '../pdfEngine';

function item(str: string, x: number, y: number, width: number, height = 10): RawTextItem {
  return { str, x, y, width, height, hasEOL: false };
}

describe('PDF tabular/quote visual layout detection', () => {
  it('detects commercial quote PDFs (like ORÇ-0022) as visual pages even with zero vector ops', () => {
    const pageW = 595;
    const rawItems: RawTextItem[] = [
      // Header
      item('KADOSH', 40, 770, 90, 20),
      item('ORÇ-0022', 490, 770, 65, 12),
      item('PISOS E REVESTIMENTOS', 40, 754, 110, 8),
      item('Emissão: 21/12/2026', 475, 754, 80, 9),
      // 2-column company/client block
      item('KADOSH SERV LTDA', 40, 710, 110, 10),
      item('CLIENTE', 310, 710, 45, 9),
      item('CNPJ 22.965.937/0001-34', 40, 694, 120, 9),
      item('Elaine Longo', 310, 694, 70, 11),
      // Table header (4 columns)
      item('Produto / serviço', 40, 630, 85, 9),
      item('Qtd.', 275, 630, 24, 9),
      item('Unitário', 355, 630, 40, 9),
      item('Total', 455, 630, 28, 9),
      // 5 product rows with multi-word descriptions
      item('Ínjoy', 40, 595, 30, 10),
      item('4 caixa', 275, 595, 35, 10),
      item('R$ 330,48', 355, 595, 48, 10),
      item('R$ 1.321,92', 455, 595, 56, 10),
      item('Autonivelante Base Protec ( 20kg) seca em 24h pct', 40, 560, 210, 10),
      item('10 un', 275, 560, 28, 10),
      item('R$ 64,54', 355, 560, 44, 10),
      item('R$ 645,40', 455, 560, 48, 10),
      item('Cola para LVT Kisafix', 40, 525, 105, 10),
      item('2 un', 275, 525, 22, 10),
      item('R$ 110,11', 355, 525, 48, 10),
      item('R$ 220,22', 455, 525, 48, 10),
      item('Primer 516 Protec 5L rende até 75m2 Galão', 40, 490, 195, 10),
      item('1 un', 275, 490, 22, 10),
      item('R$ 100,22', 355, 490, 48, 10),
      item('R$ 100,22', 455, 490, 48, 10),
      item('Rodapé Poliestireno 7cm Branco c/ Friso', 40, 455, 180, 10),
      item('8 barra', 275, 455, 35, 10),
      item('R$ 32,78', 355, 455, 44, 10),
      item('R$ 262,24', 455, 455, 48, 10),
      // Totals block
      item('Subtotal', 310, 390, 42, 10),
      item('R$ 2.881,60', 455, 390, 56, 10),
      item('Total', 310, 355, 32, 12),
      item('R$ 2.881,60', 455, 355, 62, 12)
    ];

    const layout = analyzeTextLayoutMetrics(rawItems, pageW);
    expect(layout.tableLikeLineCount).toBeGreaterThanOrEqual(4);
    expect(layout.multiCellLineCount).toBeGreaterThanOrEqual(10);

    for (const pageNum of [1, 2]) {
      expect(
        shouldRenderPageVisually({
          pageNum,
          totalChars: 1200,
          totalImageAreaRatio: 0,
          sizableImageCount: 0,
          vectorGraphicOps: 0,
          ...layout
        })
      ).toBe(true);
    }
  });

  it('detects short styled quotes/receipts using vector graphic ops + multi-cell lines', () => {
    expect(
      shouldRenderPageVisually({
        pageNum: 2,
        totalChars: 600,
        totalImageAreaRatio: 0,
        sizableImageCount: 0,
        vectorGraphicOps: 8,
        distinctXColumns: 3,
        shortItemRatio: 0.6,
        medianWordsPerLine: 5,
        rawItemCount: 16,
        tableLikeLineCount: 2,
        multiCellLineCount: 4,
        multiCellLineRatio: 0.22
      })
    ).toBe(true);
  });

  it('keeps normal single-column book prose pages in Reflow mode', () => {
    const pageW = 595;
    const rawItems: RawTextItem[] = [item('Capítulo 1 — O começo da jornada', 70, 760, 200, 10)];
    for (let i = 0; i < 26; i++) {
      rawItems.push(
        item(
          'Esta é uma linha normal de texto corrido em um livro comum para leitura confortável.',
          70,
          720 - i * 18,
          450,
          11
        )
      );
    }

    const layout = analyzeTextLayoutMetrics(rawItems, pageW);
    expect(layout.tableLikeLineCount).toBe(0);
    expect(layout.multiCellLineCount).toBe(0);
    expect(
      shouldRenderPageVisually({
        pageNum: 2,
        totalChars: 1600,
        totalImageAreaRatio: 0,
        sizableImageCount: 0,
        vectorGraphicOps: 0,
        ...layout
      })
    ).toBe(false);
  });

  it('separates out-of-order x tokens on the same y line with a space instead of gluing them', () => {
    const blocks = buildReflowBlocksFromItems(
      [
        item('ORÇ-0022', 490, 770, 65, 18),
        item('KADOSH', 40, 770, 90, 18)
      ],
      595,
      842
    );
    expect(blocks.length).toBeGreaterThanOrEqual(1);
    expect(blocks[0].text).not.toContain('ORÇ-0022KADOSH');
    expect(blocks[0].text).not.toContain('KADOSHORÇ-0022');
    expect(blocks[0].text).toContain('KADOSH');
    expect(blocks[0].text).toContain('ORÇ-0022');
  });
});
