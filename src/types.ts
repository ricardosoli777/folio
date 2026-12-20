export type ThemeId =
  | 'polen'
  | 'marfim'
  | 'sepia'
  | 'eink'
  | 'salvia'
  | 'kraft'
  | 'noturno'
  | 'azulnoite'
  | 'oled'
  | 'original';

export type FontFamilyId =
  | 'literata'
  | 'garamond'
  | 'inter'
  | 'atkinson'
  | 'lora'
  | 'merriweather'
  | 'crimson'
  | 'lexend';
export type PageMarginId = 'narrow' | 'normal' | 'wide';
export type TextAlignId = 'justify' | 'left';
export type ReadingEngine = 'reflow' | 'pdf';
export type ViewMode = 'scroll' | 'single' | 'spread';
export type ZoomMode = 'fit-width' | 'fit-page' | 'custom';

export type DocFormat = 'pdf' | 'epub' | 'xml' | 'word' | 'excel';
export type ShelfFilter = 'all' | DocFormat;

export type HighlightColor = 'yellow' | 'green' | 'pink' | 'blue';

export interface BookHighlight {
  id: string;
  page: number;
  text: string;
  color: HighlightColor;
  note?: string;
  createdAt: number;
}

export interface LibraryFoldersState {
  folders: string[];
  assignments: Record<string, string>;
}

export interface AppearanceSettings {
  theme: ThemeId;
  fontFamily: FontFamilyId;
  fontSize: number;
  lineHeight: number;
  readingEngine: ReadingEngine;
  warmth: number;
  brightness: number;
  contrast: number;
  texture: boolean;
  pageMargin: PageMarginId;
  textAlign: TextAlignId;
  paragraphSpacing: number;
  viewMode: ViewMode;
  zoomMode: ZoomMode;
  customScale: number;
}

export interface BookMeta {
  id: string;
  name: string;
  size: number;
  numPages: number;
  addedAt: number;
  lastOpened: number;
  lastPage: number;
  markedPage: number | null;
  coverDataUrl: string | null;
  format?: DocFormat;
  subtitle?: string;
  isNfe?: boolean;
  excerpt?: string;
  driveFileId?: string;
}

export interface StoredBook extends BookMeta {
  data: ArrayBuffer;
}

export interface BookProgress {
  lastPage: number;
  markedPage: number | null;
  bookmarks: number[];
  highlights?: BookHighlight[];
  zoomMode?: ZoomMode;
  customScale?: number;
  updatedAt?: number;
}

export interface SearchMatch {
  page: number;
  snippet: string;
  matchIndex: number;
}

export interface OutlineNode {
  title: string;
  page: number | null;
  children: OutlineNode[];
}

export interface ReflowBlock {
  kind: 'heading' | 'subheading' | 'paragraph';
  text: string;
}

export interface ReflowPageData {
  pageNum: number;
  blocks: ReflowBlock[];
  isImageOnly: boolean;
}
