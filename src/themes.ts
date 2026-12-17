import type { I18nKey } from './i18n';
import type { AppearanceSettings, FontFamilyId, ThemeId } from './types';

export interface PaperTheme {
  id: ThemeId;
  nameKey: I18nKey;
  subtitleKey: I18nKey;
  paperBg: string;
  homeBg: string;
  deskBg: string;
  uiBg: string;
  uiSurface: string;
  uiBorder: string;
  uiText: string;
  uiMuted: string;
  accent: string;
  accentText: string;
  canvasBlend: 'multiply' | 'normal';
  canvasFilter: string;
  isDark: boolean;
  themeColor: string;
  swatchInk: string;
}

export interface FontOption {
  id: FontFamilyId;
  name: string;
  subtitleKey: I18nKey;
  stack: string;
  sample: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: 'literata',
    name: 'Literata',
    subtitleKey: 'fontLiterataSub',
    stack: "'Literata', Georgia, serif",
    sample: 'Aa'
  },
  {
    id: 'garamond',
    name: 'EB Garamond',
    subtitleKey: 'fontGaramondSub',
    stack: "'EB Garamond', 'Book Antiqua', Palatino, serif",
    sample: 'Aa'
  },
  {
    id: 'inter',
    name: 'Inter',
    subtitleKey: 'fontInterSub',
    stack: "'Inter', system-ui, -apple-system, sans-serif",
    sample: 'Aa'
  },
  {
    id: 'atkinson',
    name: 'Atkinson',
    subtitleKey: 'fontAtkinsonSub',
    stack: "'Atkinson Hyperlegible', Verdana, sans-serif",
    sample: 'Aa'
  }
];

export const PAPER_THEMES: Record<ThemeId, PaperTheme> = {
  polen: {
    id: 'polen',
    nameKey: 'themePolenName',
    subtitleKey: 'themePolenSub',
    paperBg: '#E7DEC9',
    homeBg: '#EBE2CF',
    deskBg: '#DAD0B9',
    uiBg: 'rgba(233, 224, 204, 0.96)',
    uiSurface: '#DFD5BE',
    uiBorder: 'rgba(84, 65, 42, 0.14)',
    uiText: '#2C251E',
    uiMuted: '#665848',
    accent: '#824623',
    accentText: '#FAF4EA',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#E7DEC9',
    swatchInk: '#2C251E'
  },
  eink: {
    id: 'eink',
    nameKey: 'themeEinkName',
    subtitleKey: 'themeEinkSub',
    paperBg: '#E2E0D7',
    homeBg: '#E6E4DC',
    deskBg: '#D4D2C8',
    uiBg: 'rgba(228, 226, 217, 0.96)',
    uiSurface: '#DAD8CE',
    uiBorder: 'rgba(55, 53, 48, 0.14)',
    uiText: '#2A2926',
    uiMuted: '#5F5D57',
    accent: '#4A5D4E',
    accentText: '#F5F6F2',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#E2E0D7',
    swatchInk: '#2A2926'
  },
  sepia: {
    id: 'sepia',
    nameKey: 'themeSepiaName',
    subtitleKey: 'themeSepiaSub',
    paperBg: '#DFCCA9',
    homeBg: '#E4D3B3',
    deskBg: '#CFBB96',
    uiBg: 'rgba(225, 207, 174, 0.96)',
    uiSurface: '#D6C19B',
    uiBorder: 'rgba(92, 65, 34, 0.18)',
    uiText: '#2F2215',
    uiMuted: '#695036',
    accent: '#7A3B1E',
    accentText: '#FAF1E6',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#DFCCA9',
    swatchInk: '#2F2215'
  },
  marfim: {
    id: 'marfim',
    nameKey: 'themeMarfimName',
    subtitleKey: 'themeMarfimSub',
    paperBg: '#ECE7DB',
    homeBg: '#EFEBE0',
    deskBg: '#DED8CA',
    uiBg: 'rgba(238, 233, 222, 0.96)',
    uiSurface: '#E3DDD0',
    uiBorder: 'rgba(70, 62, 50, 0.13)',
    uiText: '#292520',
    uiMuted: '#665F56',
    accent: '#75492B',
    accentText: '#FAF5EC',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#ECE7DB',
    swatchInk: '#292520'
  },
  noturno: {
    id: 'noturno',
    nameKey: 'themeNoturnoName',
    subtitleKey: 'themeNoturnoSub',
    paperBg: '#181614',
    homeBg: '#131210',
    deskBg: '#0F0E0C',
    uiBg: 'rgba(25, 22, 19, 0.96)',
    uiSurface: '#23201C',
    uiBorder: 'rgba(220, 205, 184, 0.11)',
    uiText: '#CFC4B2',
    uiMuted: '#968B79',
    accent: '#C89263',
    accentText: '#1A140F',
    canvasBlend: 'normal',
    canvasFilter:
      'invert(0.88) hue-rotate(180deg) sepia(0.24) brightness(0.88) contrast(var(--ink-contrast))',
    isDark: true,
    themeColor: '#181614',
    swatchInk: '#CFC4B2'
  },
  original: {
    id: 'original',
    nameKey: 'themeOriginalName',
    subtitleKey: 'themeOriginalSub',
    paperBg: '#F3F1EC',
    homeBg: '#F6F4EF',
    deskBg: '#E4E2DC',
    uiBg: 'rgba(244, 242, 237, 0.96)',
    uiSurface: '#EAE7E0',
    uiBorder: 'rgba(0, 0, 0, 0.1)',
    uiText: '#242426',
    uiMuted: '#63636B',
    accent: '#2E5A88',
    accentText: '#F7F9FC',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#F3F1EC',
    swatchInk: '#242426'
  }
};

export const THEME_ORDER: ThemeId[] = [
  'polen',
  'eink',
  'sepia',
  'marfim',
  'noturno',
  'original'
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'polen',
  fontFamily: 'literata',
  fontSize: 21,
  lineHeight: 1.68,
  readingEngine: 'reflow',
  warmth: 0.05,
  brightness: 0.96,
  contrast: 1,
  texture: true,
  viewMode: 'single',
  zoomMode: 'fit-page',
  customScale: 1
};

export function getFontStack(id: FontFamilyId): string {
  return FONT_OPTIONS.find((f) => f.id === id)?.stack ?? FONT_OPTIONS[0].stack;
}

export function applyAppearanceToDocument(settings: AppearanceSettings): void {
  const theme = PAPER_THEMES[settings.theme] ?? PAPER_THEMES.polen;
  const root = document.documentElement;

  root.style.setProperty('--paper-bg', theme.paperBg);
  root.style.setProperty('--home-bg', theme.homeBg);
  root.style.setProperty('--desk-bg', theme.deskBg);
  root.style.setProperty('--ui-bg', theme.uiBg);
  root.style.setProperty('--ui-surface', theme.uiSurface);
  root.style.setProperty('--ui-border', theme.uiBorder);
  root.style.setProperty('--ui-text', theme.uiText);
  root.style.setProperty('--ui-muted', theme.uiMuted);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--accent-text', theme.accentText);
  root.style.setProperty('--canvas-blend', theme.canvasBlend);
  root.style.setProperty('--canvas-filter', theme.canvasFilter);
  root.style.setProperty('--is-dark', theme.isDark ? '1' : '0');

  root.style.setProperty('--paper-warmth', String(theme.isDark ? 0 : settings.warmth));
  root.style.setProperty('--paper-brightness', String(settings.brightness));
  const antiGlareDim = Math.max(0, Math.min(0.45, Number((1 - settings.brightness).toFixed(3))));
  root.style.setProperty('--anti-glare-dim', String(antiGlareDim));
  root.style.setProperty('--ink-contrast', String(settings.contrast));
  root.style.setProperty(
    '--grain-opacity',
    settings.texture ? (theme.isDark ? '0.035' : '0.065') : '0'
  );

  root.style.setProperty('--reading-font', getFontStack(settings.fontFamily));
  root.style.setProperty('--reading-font-size', `${settings.fontSize}px`);
  root.style.setProperty('--reading-line-height', String(settings.lineHeight));

  root.dataset.theme = theme.id;
  root.dataset.dark = theme.isDark ? 'true' : 'false';

  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.themeColor);
  }
}
