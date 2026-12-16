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
    paperBg: '#F4ECD8',
    homeBg: '#FAF6EC',
    deskBg: '#E6DBC3',
    uiBg: 'rgba(247, 241, 227, 0.95)',
    uiSurface: '#EFE5CE',
    uiBorder: 'rgba(94, 72, 46, 0.16)',
    uiText: '#2B2118',
    uiMuted: '#6E5D4B',
    accent: '#8F4A24',
    accentText: '#FFF8F0',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#F4ECD8',
    swatchInk: '#2B2118'
  },
  marfim: {
    id: 'marfim',
    nameKey: 'themeMarfimName',
    subtitleKey: 'themeMarfimSub',
    paperBg: '#F8F4EA',
    homeBg: '#FCFBF7',
    deskBg: '#EAE4D5',
    uiBg: 'rgba(250, 247, 239, 0.95)',
    uiSurface: '#F0EBD9',
    uiBorder: 'rgba(70, 62, 50, 0.14)',
    uiText: '#23201C',
    uiMuted: '#696259',
    accent: '#7A4B2A',
    accentText: '#FFF9F2',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#F8F4EA',
    swatchInk: '#23201C'
  },
  sepia: {
    id: 'sepia',
    nameKey: 'themeSepiaName',
    subtitleKey: 'themeSepiaSub',
    paperBg: '#EAD8B8',
    homeBg: '#F4EAD6',
    deskBg: '#D9C4A0',
    uiBg: 'rgba(238, 222, 194, 0.95)',
    uiSurface: '#E2CCA6',
    uiBorder: 'rgba(92, 65, 34, 0.2)',
    uiText: '#302113',
    uiMuted: '#6C5237',
    accent: '#7D3C1D',
    accentText: '#FFF5EB',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#EAD8B8',
    swatchInk: '#302113'
  },
  eink: {
    id: 'eink',
    nameKey: 'themeEinkName',
    subtitleKey: 'themeEinkSub',
    paperBg: '#E7EFE3',
    homeBg: '#F1F6EE',
    deskBg: '#D5E0D0',
    uiBg: 'rgba(235, 242, 231, 0.95)',
    uiSurface: '#DCE7D7',
    uiBorder: 'rgba(45, 72, 48, 0.16)',
    uiText: '#1F2B21',
    uiMuted: '#556958',
    accent: '#366B46',
    accentText: '#F4FBF5',
    canvasBlend: 'multiply',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#E7EFE3',
    swatchInk: '#1F2B21'
  },
  noturno: {
    id: 'noturno',
    nameKey: 'themeNoturnoName',
    subtitleKey: 'themeNoturnoSub',
    paperBg: '#1E1B18',
    homeBg: '#161412',
    deskBg: '#13110F',
    uiBg: 'rgba(29, 26, 23, 0.95)',
    uiSurface: '#292521',
    uiBorder: 'rgba(235, 220, 198, 0.12)',
    uiText: '#E9DEC9',
    uiMuted: '#A69A86',
    accent: '#D49A6A',
    accentText: '#1C1611',
    canvasBlend: 'normal',
    canvasFilter:
      'invert(0.89) hue-rotate(180deg) sepia(0.22) brightness(0.92) contrast(var(--ink-contrast))',
    isDark: true,
    themeColor: '#1E1B18',
    swatchInk: '#E9DEC9'
  },
  original: {
    id: 'original',
    nameKey: 'themeOriginalName',
    subtitleKey: 'themeOriginalSub',
    paperBg: '#FFFFFF',
    homeBg: '#FAFAFB',
    deskBg: '#E9E9EC',
    uiBg: 'rgba(255, 255, 255, 0.95)',
    uiSurface: '#F3F3F5',
    uiBorder: 'rgba(0, 0, 0, 0.1)',
    uiText: '#1A1A1D',
    uiMuted: '#66666F',
    accent: '#2E5A88',
    accentText: '#FFFFFF',
    canvasBlend: 'normal',
    canvasFilter: 'contrast(var(--ink-contrast))',
    isDark: false,
    themeColor: '#FFFFFF',
    swatchInk: '#1A1A1D'
  }
};

export const THEME_ORDER: ThemeId[] = [
  'polen',
  'marfim',
  'sepia',
  'eink',
  'noturno',
  'original'
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'polen',
  fontFamily: 'literata',
  fontSize: 21,
  lineHeight: 1.75,
  readingEngine: 'reflow',
  warmth: 0.04,
  brightness: 1,
  contrast: 1.04,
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
  root.style.setProperty('--ink-contrast', String(settings.contrast));
  root.style.setProperty(
    '--grain-opacity',
    settings.texture ? (theme.isDark ? '0.03' : '0.05') : '0'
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
