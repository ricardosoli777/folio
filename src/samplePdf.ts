import type { Locale } from './i18n';

const WIN_ANSI_EXTRAS: Record<number, number> = {
  0x20ac: 0x80, // €
  0x201a: 0x82, // ‚
  0x0192: 0x83, // ƒ
  0x201e: 0x84, // „
  0x2026: 0x85, // …
  0x2020: 0x86, // †
  0x2021: 0x87, // ‡
  0x02c6: 0x88, // ˆ
  0x2030: 0x89, // ‰
  0x0160: 0x8a, // Š
  0x2039: 0x8b, // ‹
  0x0152: 0x8c, // Œ
  0x017d: 0x8e, // Ž
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x02dc: 0x98, // ˜
  0x2122: 0x99, // ™
  0x0161: 0x9a, // š
  0x203a: 0x9b, // ›
  0x0153: 0x9c, // œ
  0x017e: 0x9e, // ž
  0x0178: 0x9f  // Ÿ
};

function encodeWinAnsiPdfLiteral(text: string): Uint8Array {
  const bytes: number[] = [0x28]; // '('
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    let b: number;
    if (code <= 0xff) {
      b = code;
    } else if (code in WIN_ANSI_EXTRAS) {
      b = WIN_ANSI_EXTRAS[code];
    } else {
      b = 0x3f; // '?'
    }
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      bytes.push(0x5c, b); // escape (, ), \
    } else if (b === 0x0a || b === 0x0d) {
      bytes.push(0x20);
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

interface TextCmd {
  font: 'F1' | 'F2' | 'F3' | 'F4' | 'F5';
  size: number;
  x: number;
  y: number;
  text: string;
}

interface PageSpec {
  drawCoverBorder?: boolean;
  commands: TextCmd[];
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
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

function buildContentStream(spec: PageSpec): Uint8Array {
  const parts: Uint8Array[] = [];

  if (spec.drawCoverBorder) {
    parts.push(
      asciiBytes(
        [
          'q',
          '0.56 0.29 0.14 RG',
          '2 w',
          '42 42 511 758 re S',
          '0.5 w',
          '52 52 491 738 re S',
          '0.72 0.56 0.40 RG',
          '1.2 w',
          '120 620 m 475 620 l S',
          '120 430 m 475 430 l S',
          'Q\n'
        ].join('\n')
      )
    );
  }

  for (const cmd of spec.commands) {
    parts.push(asciiBytes(`BT\n/${cmd.font} ${cmd.size} Tf\n1 0 0 1 ${cmd.x} ${cmd.y} Tm\n`));
    parts.push(encodeWinAnsiPdfLiteral(cmd.text));
    parts.push(asciiBytes(' Tj\nET\n'));
  }

  return concatBytes(parts);
}

function buildBookContent(locale: Locale): PageSpec[] {
  const isPt = locale === 'pt-BR';

  const coverPage: PageSpec = {
    drawCoverBorder: true,
    commands: isPt
      ? [
          { font: 'F4', size: 11, x: 185, y: 700, text: 'COLEÇÃO FOLIO · EDIÇÃO DIGITAL' },
          { font: 'F2', size: 30, x: 96, y: 568, text: 'A Arte da Leitura' },
          { font: 'F2', size: 30, x: 96, y: 530, text: 'em Papel de Livro' },
          { font: 'F3', size: 15, x: 96, y: 472, text: 'Conforto visual, tipografia viva e foco absoluto' },
          { font: 'F1', size: 13, x: 96, y: 375, text: 'Guia prático de leitura confortável para computador,' },
          { font: 'F1', size: 13, x: 96, y: 356, text: 'tablet e celular — com funcionamento 100% offline.' },
          { font: 'F5', size: 11, x: 215, y: 110, text: 'Folio · Papel Pólen Clássico' }
        ]
      : [
          { font: 'F4', size: 11, x: 185, y: 700, text: 'FOLIO EDITION · OFFLINE READER' },
          { font: 'F2', size: 30, x: 96, y: 568, text: 'The Art of Reading' },
          { font: 'F2', size: 30, x: 96, y: 530, text: 'on Real Book Paper' },
          { font: 'F3', size: 15, x: 96, y: 472, text: 'Visual comfort, clear typography, and quiet focus' },
          { font: 'F1', size: 13, x: 96, y: 375, text: 'A practical guide to effortless PDF reading across' },
          { font: 'F1', size: 13, x: 96, y: 356, text: 'desktop monitors and mobile screens — 100% offline.' },
          { font: 'F5', size: 11, x: 220, y: 110, text: 'Folio · Classic Book Cream' }
        ]
  };

  const chapters = isPt
    ? [
        {
          header: 'Capítulo 1 · Por que a cor do papel importa',
          title: '1. O segredo do papel pólen nos livros físicos',
          paragraphs: [
            'Quem já passou horas lendo um romance impresso sabe que a folha raramente é branco puro. As editoras utilizam papéis levemente amarelados — conhecidos como papel pólen ou marfim — justamente porque refletem menos luz azul e reduzem o contraste agressivo.',
            'Nas telas comuns de computador e celular, documentos em PDF costumam ser exibidos sobre um fundo #FFFFFF brilhante demais. Após vinte minutos, os olhos começam a arder, as linhas parecem vibrar e a leitura se torna cansativa.',
            'O Folio resolve isso diretamente na folha: em vez de apenas colocar uma moldura colorida ao redor, ele tinge a própria superfície da página e combina a tinta escura com textura sutil de celulose.'
          ]
        },
        {
          header: 'Capítulo 2 · Letras maiores no celular e no PC',
          title: '2. Leitura fluida em qualquer tamanho de tela',
          paragraphs: [
            'Ler um PDF diagramado para folha A4 na tela estreita de um telefone costuma exigir pinças constantes de zoom e rolagem lateral incômoda. Por isso, o modo padrão do Folio é o Texto Fluido.',
            'Nesse modo, o aplicativo extrai os parágrafos da página e os reorganiza na largura exata da sua tela, usando letras maiores e bem espaçadas por padrão. Você pode aumentar ou diminuir a fonte livremente e alternar entre quatro tipografias salvas offline: Literata, EB Garamond, Inter e Atkinson.',
            'Sempre que precisar consultar tabelas, gráficos ou o desenho original da página, basta tocar no botão PDF na barra inferior para alternar instantaneamente para o layout original.'
          ]
        },
        {
          header: 'Capítulo 3 · Foco total e marcação de parada',
          title: '3. Tela livre de distrações e aviso de onde parou',
          paragraphs: [
            'Ao abrir qualquer livro, os menus e barras saem do caminho automaticamente, deixando praticamente cem por cento da tela dedicada às palavras. Para chamar os controles de volta, basta tocar no centro da página.',
            'O aplicativo também arquiva seus PDFs na memória interna do navegador com a capa da primeira página visível na estante. Você não precisa baixar o arquivo de novo nem depender de internet.',
            'Cada página avançada é salva automaticamente. Além disso, você pode tocar no marcador de fita para fixar exatamente onde parou — e receber um aviso claro ao abrir o Folio novamente.'
          ]
        },
        {
          header: 'Capítulo 4 · Atalhos e ajustes rápidos',
          title: '4. Dominando o leitor no dia a dia',
          paragraphs: [
            'No celular, deslize para a esquerda ou direita para virar páginas no modo Texto ou Página Única. Toque no centro da folha para abrir a barra flutuante e toque no botão Aa para ajustar fonte, tamanho, brilho e tom do papel.',
            'No computador, use as setas do teclado para avançar ou voltar, as teclas + e - para aumentar ou diminuir a letra, a tecla B para marcar onde parou e Ctrl+F para pesquisar palavras em todo o livro.',
            'Experimente agora mesmo tocar no centro da tela, abrir o menu Aa e testar o tamanho da letra, as quatro fontes e os seis tons de papel!'
          ]
        },
        {
          header: 'Apêndice · Instalação Offline (PWA)',
          title: '5. Como ter o Folio sempre disponível sem internet',
          paragraphs: [
            'No Android pelo Chrome, toque no menu do navegador e escolha Instalar aplicativo. No iPhone pelo Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.',
            'No computador pelo Chrome ou Edge, clique no ícone de instalação na barra de endereços. A partir desse momento, todas as fontes, ícones, o motor de PDF e sua estante com capas funcionam integralmente offline.',
            'Boa leitura — no ritmo tranquilo de um livro de verdade.'
          ]
        }
      ]
    : [
        {
          header: 'Chapter 1 · Why paper color matters',
          title: '1. The secret behind warm book paper',
          paragraphs: [
            'Anyone who has spent an afternoon reading a printed novel knows that book pages are rarely stark white. Publishers choose cream or ivory paper because it softens harsh blue glare and creates gentler contrast for long reading sessions.',
            'On standard computer and phone screens, PDFs are usually rendered over glaring #FFFFFF backgrounds. Within twenty minutes, eye strain builds up and lines begin to feel fatiguing.',
            'Folio brings authentic book paper directly onto your screen — combining warm cream, ivory, sepia, and comfort green tones with subtle paper grain and calibrated dark-mode ink.'
          ]
        },
        {
          header: 'Chapter 2 · Comfortable text on phone and PC',
          title: '2. Fluid reading on every screen size',
          paragraphs: [
            'Reading an A4 PDF on a narrow phone screen normally forces awkward pinch-zooming and horizontal panning. That is why Folio defaults to Reflow Text mode.',
            'Reflow mode adapts paragraphs cleanly to your exact viewport width using larger, easy-to-read typography out of the box. You can scale text size smoothly and switch between four offline-bundled fonts: Literata, EB Garamond, Inter, and Atkinson.',
            'Whenever you need to inspect charts, tables, or original pagination, tap the PDF pill in the bottom bar to switch instantly back to the original PDF layout.'
          ]
        },
        {
          header: 'Chapter 3 · Quiet focus and resume notices',
          title: '3. Zero distractions and knowing where you stopped',
          paragraphs: [
            'When you open a book, toolbars fade out automatically so nearly one hundred percent of your display belongs to the text. Tap the center of the page anytime to bring controls back.',
            'Folio stores your PDFs locally inside the app along with their Page 1 cover thumbnails, keeping your personal bookshelf ready even in airplane mode.',
            'Your current page is saved automatically, and you can tap the ribbon button to explicitly mark where you stopped — receiving a clear resume notice next time you open the app.'
          ]
        },
        {
          header: 'Chapter 4 · Everyday shortcuts',
          title: '4. Fast navigation across devices',
          paragraphs: [
            'On mobile, swipe left or right to turn pages. Tap the center of the screen to reveal minimal controls, and tap Aa to adjust font family, text size, warmth, brightness, and paper color.',
            'On desktop, use Arrow keys to turn pages, + and - to resize text, B to mark where you stopped, H to hide or show bars, and Ctrl+F to search the entire document.',
            'Try tapping the center of the screen right now, opening Aa, and switching fonts and paper tones live.'
          ]
        },
        {
          header: 'Appendix · Offline Installation',
          title: '5. Keep Folio installed offline',
          paragraphs: [
            'On Android Chrome, open the browser menu and tap Install app. On iPhone Safari, tap Share and choose Add to Home Screen.',
            'On desktop Chrome or Edge, click the Install icon in the address bar. Once installed, every font, the PDF engine, and your archived library work completely offline.',
            'Enjoy unhurried, comfortable reading.'
          ]
        }
      ];

  const textPages: PageSpec[] = chapters.map((ch, idx) => {
    const cmds: TextCmd[] = [
      { font: 'F4', size: 9.5, x: 64, y: 792, text: ch.header },
      { font: 'F2', size: 19, x: 64, y: 740, text: ch.title }
    ];

    let y = 700;
    for (const para of ch.paragraphs) {
      const lines = wrapLines(para, 72);
      for (const line of lines) {
        cmds.push({ font: 'F1', size: 12, x: 64, y, text: line });
        y -= 18;
      }
      y -= 12;
    }

    cmds.push({
      font: 'F4',
      size: 10,
      x: 288,
      y: 44,
      text: `${idx + 2}`
    });

    return { commands: cmds };
  });

  return [coverPage, ...textPages];
}

export function createSampleBookPdf(locale: Locale = 'pt-BR'): Uint8Array {
  const pages = buildBookContent(locale);

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // 3..7: Fonts (F1..F5)
  // For each page i (0..N-1):
  //   pageObj = 8 + i * 2
  //   contentObj = 9 + i * 2
  const objects: Uint8Array[] = [];
  const pageCount = pages.length;
  const kidsRefs = pages.map((_, i) => `${8 + i * 2} 0 R`).join(' ');

  objects.push(asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));
  objects.push(
    asciiBytes(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj\n`)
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
  objects.push(
    asciiBytes(
      '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n'
    )
  );
  objects.push(
    asciiBytes(
      '7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n'
    )
  );

  const fontDict = '/F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R';

  for (let i = 0; i < pageCount; i++) {
    const pageObjNum = 8 + i * 2;
    const contentObjNum = 9 + i * 2;
    const streamBytes = buildContentStream(pages[i]);

    objects.push(
      asciiBytes(
        `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << ${fontDict} >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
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
