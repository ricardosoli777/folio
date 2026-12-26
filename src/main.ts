import '@fontsource/literata/latin-400.css';
import '@fontsource/literata/latin-700.css';
import '@fontsource/literata/latin-400-italic.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-700.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/atkinson-hyperlegible/latin-400-italic.css';
import '@fontsource/lora/latin-400.css';
import '@fontsource/lora/latin-700.css';
import '@fontsource/lora/latin-400-italic.css';
import '@fontsource/merriweather/latin-400.css';
import '@fontsource/merriweather/latin-700.css';
import '@fontsource/merriweather/latin-400-italic.css';
import '@fontsource/crimson-pro/latin-400.css';
import '@fontsource/crimson-pro/latin-700.css';
import '@fontsource/crimson-pro/latin-400-italic.css';
import '@fontsource/lexend/latin-400.css';
import '@fontsource/lexend/latin-700.css';
import './styles/main.css';

import {
  activateOwnerSession,
  clearOwnerSession,
  ExplainApiError,
  requestPassageExplanation,
  type ExplainChatMessage,
  type ExplainMode
} from './aiExplain';
import {
  getSavedGeminiKey,
  looksLikeGeminiKey,
  saveGeminiKey,
  suggestBookFolderWithGemini
} from './geminiApi';
import {
  cleanDictWord,
  lookupWord,
  type DictLang,
  type DictionaryResult
} from './dictionary';
import { getReadingSummary, recordPageTurn, recordReadingSeconds } from './readingStats';
import { DriveSyncService } from './driveSync';
import { applyStaticTranslations, getLocale, onLocaleChange, t } from './i18n';
import { PdfEngine } from './pdfEngine';
import {
  createEnToPtTranslator,
  createLocalTranslator,
  hasCachedTranslator,
  translatePlainText,
  translateReflowBlocks,
  type LocalTranslationSession,
  type TranslationDirection,
  type TranslationPriority
} from './translator';
import {
  downloadLocalVoice,
  getCachedStoredLocalVoiceIdsSync,
  getStoredLocalVoiceIds,
  isLocalNeuralTtsSupported,
  LOCAL_NEURAL_VOICES,
  removeLocalVoice
} from './localNeuralTts';
import { ProAccessController, type ProFeature } from './proAccess';
import {
  EDGE_NEURAL_VOICES,
  GEMINI_NEURAL_VOICES,
  getDefaultEdgeVoiceURI,
  TtsReaderController,
  type BookTtsSnapshot,
  type TtsBilingualMode,
  type TtsNoticeCode,
  type TtsState
} from './ttsReader';
import {
  addLibraryFolder,
  assignBookFolder,
  buildBookId,
  deleteArchivedBook,
  deleteLibraryFolder,
  detectDocFormat,
  formatBytes,
  getArchivedBook,
  getLastActiveBookId,
  listArchivedBooks,
  loadBookAiHistory,
  loadBookProgress,
  loadDeletedHighlights,
  loadLibraryFolders,
  loadSettings,
  recordDeletedHighlight,
  saveArchivedBook,
  saveBookAiHistory,
  saveBookProgress,
  saveDeletedHighlights,
  saveLibraryFolders,
  saveSettings,
  setBookDriveFileId,
  setLastActiveBookId,
  updateBookProgressInDb
} from './storage';
import type {
  BookHighlight,
  BookMeta,
  BookProgress,
  DocFormat,
  HighlightColor,
  LibraryFoldersState,
  ReflowBlock,
  ShelfFilter,
  StoredBook
} from './types';
import { AppearanceController } from './ui/appearance';
import type { CropController } from './ui/cropper';
import type { PdfSignerController } from './ui/pdfSigner';
import { ReaderController } from './ui/reader';
import { SearchController } from './ui/search';
import { SidebarController } from './ui/sidebar';
import { VoiceInputController, isVoiceInputSupported } from './voiceInput';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface LaunchQueueConsumer {
  files: Array<{ getFile: () => Promise<File> }>;
}

interface SaveFileHandleLike {
  name?: string;
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

interface SaveFileMeta {
  suggestedName: string;
  ext: string;
  mime: string;
  description: string;
}

function sanitizeFileName(raw: string): string {
  return raw
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveSaveFileMeta(fileName: string, format: DocFormat | null): SaveFileMeta {
  const lower = fileName.trim().toLowerCase();
  let ext = '.pdf';
  let mime = 'application/pdf';
  let description = 'PDF Document';

  if (lower.endsWith('.xml')) {
    ext = '.xml';
    mime = 'application/xml';
    description = 'XML Document';
  } else if (lower.endsWith('.epub')) {
    ext = '.epub';
    mime = 'application/epub+zip';
    description = 'EPUB E-book';
  } else if (lower.endsWith('.docx')) {
    ext = '.docx';
    mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    description = 'Word Document';
  } else if (lower.endsWith('.xlsx')) {
    ext = '.xlsx';
    mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    description = 'Excel Spreadsheet';
  } else if (lower.endsWith('.xls')) {
    ext = '.xls';
    mime = 'application/vnd.ms-excel';
    description = 'Excel Spreadsheet (Legacy)';
  } else if (lower.endsWith('.csv')) {
    ext = '.csv';
    mime = 'text/csv';
    description = 'CSV Spreadsheet';
  } else if (lower.endsWith('.pdf')) {
    ext = '.pdf';
    mime = 'application/pdf';
    description = 'PDF Document';
  } else if (format === 'epub') {
    ext = '.epub';
    mime = 'application/epub+zip';
    description = 'EPUB E-book';
  } else if (format === 'xml') {
    ext = '.xml';
    mime = 'application/xml';
    description = 'XML Document';
  } else if (format === 'word') {
    ext = '.docx';
    mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    description = 'Word Document';
  } else if (format === 'excel') {
    ext = '.xlsx';
    mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    description = 'Excel Spreadsheet';
  }

  const sanitized = sanitizeFileName(fileName) || `documento${ext}`;
  const suggestedName = sanitized.toLowerCase().endsWith(ext)
    ? sanitized
    : `${sanitized}${ext}`;

  return { suggestedName, ext, mime, description };
}

interface FolioAndroidBridge {
  port: MessagePort | null;
  queue: unknown[];
  handler: ((data: unknown, port: MessagePort | null) => void) | null;
}

interface FolioNativeReaderBridge {
  getFileMetaJson: () => string;
  getFileChunkBase64: (index: number) => string;
  openLibrary?: () => void;
  closeViewer?: () => void;
  saveFileAs?: (suggestedName: string, mimeType: string) => void;
}

declare global {
  interface Window {
    launchQueue?: {
      setConsumer: (cb: (params: LaunchQueueConsumer) => void) => void;
    };
    showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<SaveFileHandleLike>;
    __folioAndroidBridge?: FolioAndroidBridge;
    FolioNativeReader?: FolioNativeReaderBridge;
    __folioLoadNativeFile?: () => void;
  }
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = window.atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function formatDisplayTitle(fileName: string): string {
  return fileName
    .replace(/\.(pdf|epub|xml|docx|xlsx|xls|csv)$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

class FolioApp {
  private pdfEngine = new PdfEngine();
  private driveSync = new DriveSyncService();
  private proAccess = new ProAccessController();
  private appearance: AppearanceController;
  private cropper: CropController | null = null;
  private signer: PdfSignerController | null = null;
  private reader: ReaderController;
  private sidebar: SidebarController;
  private search: SearchController;
  private tts: TtsReaderController;

  private activeBookId: string | null = null;
  private activeBookName = '';
  private activeBookFormat: DocFormat | null = null;
  private activeBookCover: string | null = null;
  private activeDriveFileId: string | undefined = undefined;
  private activeProgress: BookProgress = { lastPage: 1, markedPage: null, bookmarks: [] };
  private activeStructuredCleanup: (() => void) | null = null;
  private translateAbort: AbortController | null = null;
  private liveTranslateEnabled = false;
  private liveTranslateCache = new Map<string, Map<number, ReflowBlock[]>>();
  private liveTranslateInflight = new Map<string, Promise<ReflowBlock[]>>();
  private livePrefetchAbort: AbortController | null = null;
  private livePrefetchTimer: number | null = null;
  private bilingualAudioCache = new Map<string, string>();
  private sharedOnlyMode = false;
  private sharedRecord: StoredBook | null = null;
  private quickLocalMode = false;
  private quickLocalRecord: StoredBook | null = null;
  private aiCurrentPassage = '';
  private aiCurrentMode: ExplainMode = 'explain';
  private aiCurrentAnswer = '';
  private aiHistory: ExplainChatMessage[] = [];
  private aiAbort: AbortController | null = null;
  private voiceInput = new VoiceInputController();
  private aiQuestionWasDictated = false;
  private ttsBarCollapsed = (() => {
    try {
      return localStorage.getItem('folio.tts.barCollapsed.v1') === '1';
    } catch {
      return false;
    }
  })();
  private pendingResumeBookTts: BookTtsSnapshot | null = null;
  private aiAutoResumeTimer: number | null = null;
  private aiAutoResumeSec = 0;
  private selectionDebounceTimer: number | null = null;
  private pendingSelectionText = '';

  private activeFilter: ShelfFilter | 'stats' = 'all';
  private activeFolder = 'all';
  private libraryQuery = '';
  private cachedBooks: BookMeta[] = [];
  private libraryRefreshSeq = 0;
  private lastTrackedPage = 0;
  private dictAbort: AbortController | null = null;
  private lastDriveSyncAt = 0;
  private driveSyncInFlight = false;
  private metadataSyncTimer: number | null = null;
  private aiOrganizingFolders = false;
  private folderBar = document.getElementById('folder-bar')!;
  private btnTtsBarSleep = document.getElementById('btn-tts-bar-sleep') as HTMLButtonElement;
  private btnSheetAiRecap = document.getElementById('btn-sheet-ai-recap') as HTMLButtonElement;
  private btnSheetHighlights = document.getElementById('btn-sheet-highlights') as HTMLButtonElement;

  private deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
  private toastTimer: number | null = null;
  private dbSaveTimer: number | null = null;
  private driveProgressTimer: number | null = null;

  // DOM references
  private libraryView = document.getElementById('library-view')!;
  private readerScroll = document.getElementById('reader-scroll')!;
  private docViewerHost = document.getElementById('doc-viewer-host')!;
  private progressTrack = document.getElementById('progress-track')!;
  private progressBar = document.getElementById('progress-bar')!;
  private docMeta = document.getElementById('doc-meta')!;
  private docTitle = document.getElementById('doc-title')!;
  private bottomPageLabel = document.getElementById('b-page-label')!;
  private appearanceBtnLabel = document.getElementById('appearance-btn-label')!;
  private bookmarkBtn = document.getElementById('btn-bookmark')!;
  private fileInput = document.getElementById('file-input') as HTMLInputElement;
  private dropOverlay = document.getElementById('drop-overlay')!;
  private toastEl = document.getElementById('toast')!;

  private shelfToolbar = document.getElementById('shelf-toolbar')!;
  private shelfTabs = document.getElementById('shelf-tabs')!;
  private shelfGrid = document.getElementById('shelf-grid')!;
  private statsView = document.getElementById('stats-view')!;
  private libSearchWrap = document.getElementById('lib-search-wrap')!;
  private dictBackdrop = document.getElementById('dict-backdrop')!;
  private dictModal = document.getElementById('dict-modal')!;
  private inputDictWord = document.getElementById('input-dict-word') as HTMLInputElement;
  private selectDictLang = document.getElementById('select-dict-lang') as HTMLSelectElement;
  private dictResult = document.getElementById('dict-result')!;
  private shelfEmpty = document.getElementById('shelf-empty')!;
  private shelfEmptyTitle = document.getElementById('shelf-empty-title')!;
  private shelfEmptyDesc = document.getElementById('shelf-empty-desc')!;
  private shelfEmptyActions = document.getElementById('shelf-empty-actions')!;
  private shelfCount = document.getElementById('shelf-count')!;
  private librarySearch = document.getElementById('library-search') as HTMLInputElement;

  private installModal = document.getElementById('install-modal')!;
  private installBackdrop = document.getElementById('install-backdrop')!;

  // Drive DOM references
  private btnDriveSync = document.getElementById('btn-drive-sync')!;
  private driveBtnLabel = document.getElementById('drive-btn-label')!;
  private driveModal = document.getElementById('drive-modal')!;
  private driveBackdrop = document.getElementById('drive-backdrop')!;
  private driveStatusBox = document.getElementById('drive-status-box')!;
  private driveConnectedEmail = document.getElementById('drive-connected-email')!;
  private driveClientIdBox = document.getElementById('drive-clientid-box')!;
  private inputDriveClientId = document.getElementById('input-drive-clientid') as HTMLInputElement;
  private btnDriveConnect = document.getElementById('btn-drive-connect')!;
  private btnDriveSyncNow = document.getElementById('btn-drive-sync-now')!;
  private btnDriveDisconnect = document.getElementById('btn-drive-disconnect')!;

  private btnTranslatePt = document.getElementById('btn-translate-pt') as HTMLButtonElement;
  private rowLiveTranslate = document.getElementById('row-live-translate')!;
  private toggleLiveTranslate = document.getElementById('toggle-live-translate') as HTMLInputElement;
  private translateProgressBox = document.getElementById('translate-progress-box')!;
  private translateStatusText = document.getElementById('translate-status-text')!;
  private translateProgressFill = document.getElementById('translate-progress-fill')!;
  private btnTranslateCancel = document.getElementById('btn-translate-cancel')!;
  private sharedBrandPill = document.getElementById('shared-brand-pill')!;
  private shareSection = document.getElementById('share-section')!;
  private btnShareActiveBook = document.getElementById('btn-share-active-book') as HTMLButtonElement;
  private btnSaveSharedBook = document.getElementById('btn-save-shared-book') as HTMLButtonElement;
  private btnSaveLocalQuick = document.getElementById('btn-save-local-quick') as HTMLButtonElement;
  private btnSaveAs = document.getElementById('btn-save-as') as HTMLButtonElement;
  private btnSheetSaveAs = document.getElementById('btn-sheet-save-as') as HTMLButtonElement;
  private btnSharedInstall = document.getElementById('btn-shared-install') as HTMLButtonElement;
  private btnSheetSharedInstall = document.getElementById(
    'btn-sheet-shared-install'
  ) as HTMLButtonElement;

  // TTS & AI Explain DOM references
  private btnTtsToggle = document.getElementById('btn-tts-toggle') as HTMLButtonElement;
  private ttsMiniBar = document.getElementById('tts-mini-bar')!;
  private btnTtsBarPlay = document.getElementById('btn-tts-bar-play')!;
  private btnTtsBarAsk = document.getElementById('btn-tts-bar-ask') as HTMLButtonElement;
  private ttsBarPlayLabel = document.getElementById('tts-bar-play-label')!;
  private btnTtsBarRate = document.getElementById('btn-tts-bar-rate')!;
  private btnTtsBarStop = document.getElementById('btn-tts-bar-stop')!;
  private btnTtsBarCollapse = document.getElementById('btn-tts-bar-collapse') as HTMLButtonElement;
  private ttsVoiceSelect = document.getElementById('tts-voice-select') as HTMLSelectElement;
  private localVoicesBlock = document.getElementById('local-voices-block')!;
  private localVoicesList = document.getElementById('local-voices-list')!;
  private storedLocalVoiceIds = new Set<string>(getCachedStoredLocalVoiceIdsSync());
  private downloadingLocalVoices = new Map<string, number>();

  private btnAiExplain = document.getElementById('btn-ai-explain') as HTMLButtonElement;
  private btnSheetAiExplain = document.getElementById('btn-sheet-ai-explain') as HTMLButtonElement;
  private btnHighlighterMode = document.getElementById('btn-highlighter-mode') as HTMLButtonElement;
  private highlighterDock = document.getElementById('highlighter-dock') as HTMLElement;
  private btnHlDockList = document.getElementById('btn-hl-dock-list') as HTMLButtonElement;
  private btnHlDockDone = document.getElementById('btn-hl-dock-done') as HTMLButtonElement;
  private highlightActionPill = document.getElementById('highlight-action-pill') as HTMLElement;
  private highlighterMode = false;
  private highlighterColor: HighlightColor = 'yellow';
  private activeEditHighlight: BookHighlight | null = null;
  private selectionExplainPill = document.getElementById('selection-explain-pill') as HTMLElement;
  private aiBackdrop = document.getElementById('ai-backdrop')!;
  private aiPanel = document.getElementById('ai-explain-panel')!;
  private btnAiClearHistory = document.getElementById('btn-ai-clear-history') as HTMLButtonElement;
  private aiExcerptQuote = document.getElementById('ai-excerpt-quote')!;
  private aiKeyBox = document.getElementById('ai-key-box')!;
  private inputAiKey = document.getElementById('input-ai-key') as HTMLInputElement;
  private aiAnswerBox = document.getElementById('ai-answer-box')!;
  private aiResumeBanner = document.getElementById('ai-resume-banner')!;
  private aiResumeText = document.getElementById('ai-resume-text')!;
  private btnAiAskAgain = document.getElementById('btn-ai-ask-again') as HTMLButtonElement;
  private btnAiResumeBook = document.getElementById('btn-ai-resume-book') as HTMLButtonElement;
  private aiAnswerActions = document.getElementById('ai-answer-actions')!;
  private aiQuestionForm = document.getElementById('ai-question-form') as HTMLFormElement;
  private inputAiQuestion = document.getElementById('input-ai-question') as HTMLInputElement;
  private btnAiMic = document.getElementById('btn-ai-mic') as HTMLButtonElement;
  private aiMicStatus = document.getElementById('ai-mic-status')!;
  private btnAiListen = document.getElementById('btn-ai-listen') as HTMLButtonElement;
  private inputSheetAiKey = document.getElementById('input-sheet-ai-key') as HTMLInputElement;
  private btnSheetAiKeyClear = document.getElementById(
    'btn-sheet-ai-key-clear'
  ) as HTMLButtonElement;
  private sheetAiKeyStatus = document.getElementById('sheet-ai-key-status')!;
  private aiKeySettingsSection = document.getElementById('ai-key-settings-section')!;
  private toggleGeminiTts = document.getElementById('toggle-gemini-tts') as HTMLInputElement;
  private proPlanStatus = document.getElementById('pro-plan-status')!;
  private btnProPlanOpen = document.getElementById('btn-pro-plan-open') as HTMLButtonElement;
  private proBackdrop = document.getElementById('pro-backdrop')!;
  private proModal = document.getElementById('pro-modal')!;
  private proModalReason = document.getElementById('pro-modal-reason')!;
  private btnProToggleSim = document.getElementById('btn-pro-toggle-sim') as HTMLButtonElement;
  private ttsSection = document.getElementById('tts-section')!;

  constructor() {
    this.purgeLegacyLiveTranslateCache();
    applyStaticTranslations();
    document.documentElement.lang = getLocale();
    document.title = t('appTitle');

    const initialSettings = loadSettings();

    this.appearance = new AppearanceController({
      initial: initialSettings,
      onChange: (next, changedKeys) => {
        saveSettings(next);
        void this.reader.refreshForSettingsChange(changedKeys);
      }
    });

    this.sidebar = new SidebarController({
      engine: this.pdfEngine,
      onJumpToPage: (page) => void this.reader.goToPage(page),
      onToggleBookmark: (page) => this.toggleBookmarkForPage(page),
      onDeleteHighlight: (id) => this.deleteHighlightById(id),
      onEditHighlightNote: (hl) => this.editHighlightNote(hl),
      onExportHighlights: () => this.exportHighlightsMarkdown()
    });

    this.search = new SearchController({
      engine: this.pdfEngine,
      onJumpToPage: (page) => void this.reader.goToPage(page)
    });

    this.reader = new ReaderController({
      engine: this.pdfEngine,
      getSettings: () => this.appearance.current,
      onPageChange: (page, numPages, leafIndex, totalLeaves) =>
        this.handlePageChange(page, numPages, leafIndex, totalLeaves),
      onToggleImmersive: () => this.toggleImmersive(),
      onAdjustFontSize: (delta) => {
        this.appearance.adjustFontSize(delta);
        this.showToast(`${this.appearance.current.fontSize}px`);
      },
      onToggleEngine: () => this.toggleReadingEngine(),
      onRequestSearch: () => this.search.open(),
      onRequestMarkStopped: () => this.markCurrentPageAsStopped(),
      onRequestFullscreen: () => void this.toggleFullscreen(),
      isReflowPageInstant: (pageNum) => this.isLiveReflowPageInstant(pageNum),
      resolveReflowBlocks: (pageNum, blocks, signal) =>
        this.resolveLiveReflowBlocks(pageNum, blocks, signal),
      onAfterReflowPage: (pageNum) => this.prefetchNextTranslatedPage(pageNum),
      onManualNavigation: () => this.tts.stop(),
      onZoomChange: (percent, isCustom) => this.syncZoomUi(percent, isCustom),
      getHighlightsForPage: (page) =>
        (this.activeProgress.highlights ?? []).filter((h) => h.page === page),
      onHighlightClick: (hl) => this.openHighlightActionPill(hl),
      onQuickHighlightTap: (text, page) =>
        this.addHighlightForActiveBook(text, this.highlighterColor, undefined, page)
    });

    this.tts = new TtsReaderController({
      onStateChange: (state) => this.syncTtsUi(state),
      onHighlight: (blockIdx) => this.reader.highlightTtsBlock(blockIdx),
      onVoicesChanged: () => this.populateTtsVoices(),
      onEmpty: () => this.showToast(t('ttsEmptyToast')),
      onEndOfBook: () => this.showToast(t('ttsEndedToast')),
      onError: () => this.showToast(t('ttsUnsupportedToast')),
      getGeminiApiKey: () => getSavedGeminiKey(),
      translateSpeechText: (text, direction, signal) =>
        this.translateTextForBilingualAudio(text, direction, signal),
      onSleepTimerChange: (remainingSec) => this.syncTtsSleepUi(remainingSec),
      onSleepTimerDone: () => this.showToast(t('ttsSleepDoneToast')),
      onNotice: (code: TtsNoticeCode, detail?: string) => {
        const cleanDetail = detail?.trim() || (getLocale() === 'en' ? 'check connection or settings' : 'verifique a conexão ou configurações');
        if (code === 'fallback_offline') {
          this.showToast(t('ttsFallbackOfflineToast'));
        } else if (code === 'edge_failed') {
          this.showToast(t('ttsEdgeFailedToast', { detail: cleanDetail }));
        } else if (code === 'local_failed') {
          this.showToast(t('ttsLocalFailedToast', { detail: cleanDetail }));
        } else if (code === 'gemini_key_invalid') {
          this.showToast(
            detail
              ? `${t('ttsGeminiKeyInvalidToast')} (${detail})`
              : t('ttsGeminiKeyInvalidToast')
          );
        } else if (code === 'gemini_rate_limited') {
          this.showToast(t('ttsGeminiRateLimitedToast', { detail: cleanDetail }));
        } else if (code === 'gemini_failed') {
          this.showToast(t('ttsGeminiFailedToast', { detail: cleanDetail }));
        } else if (code === 'gemini_fallback_offline') {
          this.showToast(t('ttsGeminiFallbackToast'));
        }
      }
    });

    this.bindGlobalEvents();
    this.syncTtsUi('idle');
    this.populateTtsVoices();
    void this.syncAiKeyUi();
    this.syncProUi();
    void this.proAccess.init().then(() => {
      this.syncProUi();
      void this.syncAiKeyUi();
    });
    this.renderLocalVoicesManager();
    this.syncDriveUi();
    this.registerServiceWorker();
    this.setupOsLaunchIntegrations();

    window.setInterval(() => {
      if (this.activeBookId && document.visibilityState === 'visible') {
        recordReadingSeconds(15);
      }
    }, 15_000);

    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('share')?.trim();

    const activeGoogleToken = this.driveSync.getAccessToken();
    if (activeGoogleToken) {
      void activateOwnerSession(activeGoogleToken).then((status) => {
        if (status === 'ok') {
          this.proAccess.setOwnerVerified(true);
          this.syncProUi();
        }
      });
      if (!this.isNativeAndroidReader && !shareId) {
        void this.runFullDriveSync(true);
      }
    } else if (!this.isNativeAndroidReader && !shareId && this.driveSync.shouldAutoReconnect()) {
      void this.attemptDriveAutoReconnect();
    }

    if (this.isNativeAndroidReader || params.get('native_reader') === '1') {
      this.libraryView.hidden = true;
    } else if (shareId) {
      const shareName = params.get('name')?.trim() || 'Livro.pdf';
      void this.openSharedBookFromUrl(shareId, shareName);
    } else {
      void this.refreshLibrary();
    }

    onLocaleChange(() => {
      this.appearance.refreshTranslations();
      this.syncDriveUi();
      this.syncProUi();
      void this.syncAiKeyUi();
      this.renderLocalVoicesManager();
      void this.refreshLibrary();
    });
  }

  private get isNativeAndroidReader(): boolean {
    return Boolean(window.FolioNativeReader?.getFileMetaJson);
  }

  private get isEphemeralMode(): boolean {
    return this.sharedOnlyMode || this.quickLocalMode;
  }

  private bindGlobalEvents(): void {
    const triggerPick = () => this.fileInput.click();
    document.getElementById('btn-open-file')!.addEventListener('click', triggerPick);
    document.getElementById('btn-welcome-open')!.addEventListener('click', triggerPick);

    this.fileInput.addEventListener('change', () => {
      const files = Array.from(this.fileInput.files ?? []);
      this.fileInput.value = '';
      if (files.length > 0) {
        void this.importFiles(files);
      }
    });

    this.shelfTabs.querySelectorAll<HTMLButtonElement>('.shelf-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = (btn.dataset.filter as ShelfFilter | 'stats') || 'all';
        this.activeFilter = filter;
        this.shelfTabs.querySelectorAll('.shelf-tab').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.renderCurrentLibraryView();
      });
    });

    this.librarySearch.addEventListener('input', () => {
      this.libraryQuery = this.librarySearch.value;
      this.renderCurrentLibraryView();
    });

    document.getElementById('btn-back-library')!.addEventListener('click', () => {
      if (this.isNativeAndroidReader && typeof window.FolioNativeReader?.openLibrary === 'function') {
        window.FolioNativeReader.openLibrary();
        return;
      }
      this.closeBookToLibrary();
    });

    this.bookmarkBtn.addEventListener('click', () => this.markCurrentPageAsStopped());

    this.btnShareActiveBook.addEventListener('click', () => {
      if (!this.requirePro('share')) return;
      if (this.activeBookId) {
        void this.shareBookById(this.activeBookId);
      }
    });

    this.btnSaveSharedBook.addEventListener('click', () => {
      void this.saveCurrentSharedBookToLibrary();
    });

    this.btnSaveLocalQuick.addEventListener('click', () => {
      void this.saveCurrentSharedBookToLibrary();
    });

    this.btnSaveAs.addEventListener('click', () => {
      void this.saveActiveDocumentAs();
    });

    this.btnSheetSaveAs.addEventListener('click', () => {
      this.appearance.close();
      void this.saveActiveDocumentAs();
    });

    this.btnSharedInstall.addEventListener('click', () => {
      void this.triggerInstallAppFlow();
    });

    this.btnSheetSharedInstall.addEventListener('click', () => {
      void this.triggerInstallAppFlow();
    });

    // Text-to-Speech Audio Reader
    const toggleTtsPlayback = () => {
      if (!this.requirePro('tts')) return;
      this.tts.prepareAudioGesture();
      void (async () => {
        if (this.tts.currentState === 'idle') {
          const ready = await this.ensureNeuralVoiceBeforePlay();
          if (!ready) return;
        }
        this.syncTtsMediaMetadata();
        await this.tts.togglePlayPause(
          () => this.reader.getCurrentPageSpeakableBlocks(),
          () => this.reader.advanceOneStepForTts(),
          () => this.reader.retreatOneStepForTts(),
          () => this.reader.peekNextStepSpeakableBlocks()
        );
      })();
    };
    this.btnTtsToggle.addEventListener('click', toggleTtsPlayback);
    this.btnTtsBarPlay.addEventListener('click', toggleTtsPlayback);
    document.getElementById('btn-tts-test-voice')?.addEventListener('click', () => {
      if (!this.requirePro('tts')) return;
      this.tts.prepareAudioGesture();
      void (async () => {
        const ready = await this.ensureNeuralVoiceBeforePlay();
        if (!ready) return;
        this.syncTtsMediaMetadata();
        await this.tts.speakStandaloneText(t('ttsTestVoiceSample'));
      })();
    });
    this.btnTtsBarAsk.addEventListener('click', () => {
      void this.interruptTtsAndAskAi();
    });
    this.btnTtsBarCollapse.addEventListener('click', () => {
      this.ttsBarCollapsed = !this.ttsBarCollapsed;
      try {
        localStorage.setItem('folio.tts.barCollapsed.v1', this.ttsBarCollapsed ? '1' : '0');
      } catch {
        // ignore
      }
      this.syncTtsUi(this.tts.currentState);
    });
    this.btnTtsBarStop.addEventListener('click', () => this.tts.stop());
    this.ttsSection.addEventListener('click', (e) => {
      if (!this.proAccess.isPro) {
        e.preventDefault();
        e.stopPropagation();
        this.openProModal('tts');
      }
    });
    this.btnTtsBarRate.addEventListener('click', () => {
      const next = this.tts.cycleRate();
      this.syncTtsSpeedChips(next);
      this.btnTtsBarRate.textContent = `${next}x`;
    });

    const applySleepTimer = (minutes: number) => {
      this.tts.setSleepTimer(minutes > 0 ? minutes : null);
      this.syncTtsSleepChips(minutes);
      if (minutes > 0) {
        this.showToast(t('ttsSleepActiveToast', { min: minutes }));
      }
    };
    document.querySelectorAll<HTMLButtonElement>('[data-tts-sleep]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applySleepTimer(Number(btn.dataset.ttsSleep || 0));
      });
    });
    this.btnTtsBarSleep.addEventListener('click', () => {
      const steps = [0, 10, 15, 30, 45];
      const rem = this.tts.getSleepTimerRemainingSec();
      const curMin = rem ? Math.ceil(rem / 60) : 0;
      const nextIdx = (steps.findIndex((s) => s >= curMin) + 1) % steps.length;
      applySleepTimer(steps[nextIdx]);
    });

    window.addEventListener('pagehide', () => this.tts.stop());
    window.addEventListener('beforeunload', () => this.tts.stop());

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      this.syncTtsUi(this.tts.reconcileVisibilityState());
      if (this.isNativeAndroidReader) return;
      if (this.driveSync.isConnected() && Date.now() - this.lastDriveSyncAt > 120_000) {
        void this.runFullDriveSync(true);
      } else if (!this.driveSync.isConnected() && this.driveSync.shouldAutoReconnect()) {
        void this.attemptDriveAutoReconnect();
      }
    });

    this.ttsVoiceSelect.addEventListener('change', () => {
      void (async () => {
        const selected = this.ttsVoiceSelect.value;
        const selectedLabel =
          this.ttsVoiceSelect.selectedOptions?.[0]?.textContent?.trim() || selected;
        if (!selected) return;

        if (selected.startsWith('gemini:')) {
          if (!this.requirePro('tts')) {
            this.populateTtsVoices();
            return;
          }
          const key = await getSavedGeminiKey();
          if (!key) {
            this.showToast(t('ttsGeminiNeedKeyToast'));
            this.populateTtsVoices();
            this.aiKeySettingsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            this.inputSheetAiKey.focus();
            return;
          }
          if (!looksLikeGeminiKey(key)) {
            this.showToast(t('ttsGeminiNeedOpenAiKeyToast'));
            this.populateTtsVoices();
            this.aiKeySettingsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            this.inputSheetAiKey.focus();
            return;
          }
          this.tts.setVoice(selected);
          this.toggleGeminiTts.checked = true;
          this.populateTtsVoices();
          this.renderLocalVoicesManager();
          this.showToast(t('ttsVoiceChangedToast', { name: selectedLabel }));
          return;
        }
        this.tts.setVoice(selected);
        this.toggleGeminiTts.checked = this.proAccess.isPro && this.tts.isGeminiEnabled;
        this.populateTtsVoices();
        this.renderLocalVoicesManager();
        this.showToast(t('ttsVoiceChangedToast', { name: selectedLabel }));
      })();
    });

    this.toggleGeminiTts.addEventListener('change', () => {
      void (async () => {
        if (!this.requirePro('tts')) {
          this.toggleGeminiTts.checked = false;
          return;
        }
        if (this.toggleGeminiTts.checked) {
          const key = await getSavedGeminiKey();
          if (!key) {
            this.toggleGeminiTts.checked = false;
            this.showToast(t('ttsGeminiNeedKeyToast'));
            this.inputSheetAiKey.focus();
            return;
          }
          if (!looksLikeGeminiKey(key)) {
            this.toggleGeminiTts.checked = false;
            this.showToast(t('ttsGeminiNeedOpenAiKeyToast'));
            return;
          }
          this.tts.setGeminiEnabled(true);
          this.populateTtsVoices();
          this.showToast(t('ttsGeminiEnabledToast'));
        } else {
          this.tts.setGeminiEnabled(false);
          this.tts.setVoice(getDefaultEdgeVoiceURI(getLocale()));
          this.populateTtsVoices();
          this.renderLocalVoicesManager();
          this.showToast(t('ttsGeminiDisabledToast'));
        }
      })();
    });
    document.querySelectorAll<HTMLButtonElement>('[data-tts-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rate = Number(btn.dataset.ttsRate);
        if (Number.isFinite(rate)) {
          this.tts.setRate(rate);
          this.syncTtsSpeedChips(rate);
          this.btnTtsBarRate.textContent = `${rate}x`;
        }
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-tts-bilingual]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.ttsBilingual;
        const mode: TtsBilingualMode =
          raw === 'en-to-pt' || raw === 'pt-to-en' ? raw : 'off';

        if (mode !== 'off' && !hasCachedTranslator(mode)) {
          void createLocalTranslator(mode, () => undefined).catch(() => undefined);
        }

        this.tts.setBilingualMode(mode);
        this.syncTtsBilingualChips(mode);

        if (mode !== 'off' && this.liveTranslateEnabled) {
          this.liveTranslateEnabled = false;
          this.toggleLiveTranslate.checked = false;
          this.cancelLivePrefetch();
          void this.reader.reloadCurrentView();
        }

        if (mode === 'en-to-pt') {
          this.showToast(t('ttsBilingualEnPtToast'));
        } else if (mode === 'pt-to-en') {
          this.showToast(t('ttsBilingualPtEnToast'));
        } else {
          this.showToast(t('ttsBilingualOffToast'));
        }
      });
    });

    // AI Passage Explainer
    this.btnAiExplain.addEventListener('click', () => {
      void this.openAiExplainForSelectionOrPage(true);
    });
    this.btnAiClearHistory.addEventListener('click', () => {
      this.aiHistory = [];
      this.aiCurrentAnswer = '';
      this.aiAnswerActions.hidden = true;
      this.btnAiClearHistory.hidden = true;
      if (this.activeBookId) {
        void saveBookAiHistory(this.activeBookId, []);
      }
      this.renderAiConversation(false);
      this.showToast(t('aiHistoryClearedToast'));
    });
    this.btnSheetAiExplain.addEventListener('click', () => {
      this.appearance.close();
      void this.openAiExplainForSelectionOrPage(false);
    });
    this.btnSheetAiRecap.addEventListener('click', () => {
      this.appearance.close();
      void this.openAiRecap();
    });
    this.btnSheetHighlights.addEventListener('click', () => {
      this.appearance.close();
      this.sidebar.openTab('highlights');
    });
    document.getElementById('btn-sheet-highlighter')?.addEventListener('click', () => {
      this.appearance.close();
      this.setHighlighterMode(true, true);
    });
    this.btnHighlighterMode.addEventListener('click', () => {
      this.setHighlighterMode(!this.highlighterMode, !this.highlighterMode);
    });
    this.highlighterDock.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.highlighterDock
      .querySelectorAll<HTMLButtonElement>('[data-dock-color]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          this.highlighterColor = (btn.dataset.dockColor as HighlightColor) || 'yellow';
          this.syncHighlighterDockUi();
        });
      });
    this.btnHlDockList.addEventListener('click', () => {
      this.sidebar.openTab('highlights');
    });
    this.btnHlDockDone.addEventListener('click', () => {
      this.setHighlighterMode(false);
    });

    this.highlightActionPill.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.highlightActionPill
      .querySelectorAll<HTMLButtonElement>('[data-edit-hl-color]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const hl = this.activeEditHighlight;
          const color = (btn.dataset.editHlColor as HighlightColor) || 'yellow';
          this.hideHighlightActionPill();
          if (hl) {
            this.updateHighlightColor(hl.id, color);
          }
        });
      });
    document.getElementById('btn-hl-action-note')!.addEventListener('click', (e) => {
      e.stopPropagation();
      const hl = this.activeEditHighlight;
      this.hideHighlightActionPill();
      if (hl) {
        this.editHighlightNote(hl);
      }
    });
    document.getElementById('btn-hl-action-explain')!.addEventListener('click', (e) => {
      e.stopPropagation();
      const hl = this.activeEditHighlight;
      this.hideHighlightActionPill();
      if (hl) {
        void this.openAiExplainPanel(hl.text);
      }
    });
    document.getElementById('btn-hl-action-delete')!.addEventListener('click', (e) => {
      e.stopPropagation();
      const hl = this.activeEditHighlight;
      this.hideHighlightActionPill();
      if (hl) {
        this.deleteHighlightById(hl.id);
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (this.highlightActionPill.hidden) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('#highlight-action-pill, mark.folio-hl')) return;
      this.hideHighlightActionPill();
    });

    this.selectionExplainPill.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.selectionExplainPill.querySelectorAll<HTMLButtonElement>('[data-hl-color]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const color = (btn.dataset.hlColor as HighlightColor) || 'yellow';
        const passage = this.pendingSelectionText;
        this.hideSelectionExplainPill();
        window.getSelection()?.removeAllRanges();
        if (passage) {
          this.addHighlightForActiveBook(passage, color);
        }
      });
    });
    document.getElementById('btn-sel-note')!.addEventListener('click', (e) => {
      e.stopPropagation();
      const passage = this.pendingSelectionText;
      this.hideSelectionExplainPill();
      window.getSelection()?.removeAllRanges();
      if (passage) {
        const note = window.prompt(t('hlNotePrompt'), '')?.trim() || undefined;
        this.addHighlightForActiveBook(passage, 'yellow', note);
      }
    });
    this.selectionExplainPill.addEventListener('pointerdown', (e) => {
      e.preventDefault();
    });
    document.getElementById('btn-sel-dict')!.addEventListener('click', (e) => {
      e.stopPropagation();
      const passage = this.pendingSelectionText || window.getSelection()?.toString().trim() || '';
      this.hideSelectionExplainPill();
      this.openDictionaryModal(passage);
    });
    document.getElementById('btn-dict-close')!.addEventListener('click', () => {
      this.closeDictionaryModal();
    });
    this.dictBackdrop.addEventListener('click', () => this.closeDictionaryModal());
    document.getElementById('dict-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.runDictionaryLookup(this.inputDictWord.value);
    });
    this.selectDictLang.addEventListener('change', () => {
      if (this.inputDictWord.value.trim()) {
        void this.runDictionaryLookup(this.inputDictWord.value);
      }
    });
    document.getElementById('btn-sel-explain')!.addEventListener('click', (e) => {
      e.stopPropagation();
      const passage = this.pendingSelectionText;
      this.hideSelectionExplainPill();
      if (passage) {
        void this.openAiExplainPanel(passage);
      }
    });

    document.getElementById('btn-ai-close')!.addEventListener('click', () => {
      this.closeAiExplainPanel();
    });
    this.aiBackdrop.addEventListener('click', () => this.closeAiExplainPanel());

    document.getElementById('btn-ai-key-toggle')!.addEventListener('click', () => {
      this.aiKeyBox.hidden = !this.aiKeyBox.hidden;
      if (!this.aiKeyBox.hidden) {
        void getSavedGeminiKey().then((key) => {
          this.inputAiKey.value = key;
          this.inputAiKey.focus();
        });
      }
    });

    document.getElementById('btn-ai-key-save')!.addEventListener('click', () => {
      void (async () => {
        const val = this.inputAiKey.value.trim();
        if (val && !looksLikeGeminiKey(val)) {
          this.showToast(t('aiInvalidKeyToast'));
          return;
        }
        await saveGeminiKey(val);
        if (val && this.proAccess.isPro) {
          this.tts.setGeminiEnabled(true);
        }
        await this.syncAiKeyUi();
        this.aiKeyBox.hidden = true;
        this.showToast(val ? t('aiKeySavedToast') : t('aiKeyRemovedToast'));
        if (val && this.aiCurrentPassage) {
          void this.runAiExplanation(this.aiCurrentMode, this.inputAiQuestion.value.trim());
        }
      })();
    });

    document.getElementById('btn-sheet-ai-key-save')!.addEventListener('click', () => {
      void (async () => {
        const val = this.inputSheetAiKey.value.trim();
        if (val && !looksLikeGeminiKey(val)) {
          this.showToast(t('aiInvalidKeyToast'));
          return;
        }
        await saveGeminiKey(val);
        if (val && this.proAccess.isPro) {
          this.tts.setGeminiEnabled(true);
        }
        await this.syncAiKeyUi();
        this.showToast(val ? t('aiKeySavedToast') : t('aiKeyRemovedToast'));
      })();
    });

    this.btnSheetAiKeyClear.addEventListener('click', () => {
      void (async () => {
        await saveGeminiKey('');
        await this.syncAiKeyUi();
        this.showToast(t('aiKeyRemovedToast'));
      })();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-ai-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.aiMode as ExplainMode;
        if (!mode || !this.aiCurrentPassage) return;
        this.cancelAiAutoResumeCountdown();
        this.voiceInput.abort();
        this.resetAiMicUi();
        this.setActiveAiModeChip(mode);
        void this.runAiExplanation(mode);
      });
    });

    this.btnAiMic.addEventListener('click', () => {
      if (this.voiceInput.isListening) {
        this.voiceInput.stop();
        return;
      }
      if (!this.aiCurrentPassage) return;
      this.startAiVoiceDictation(false);
    });

    this.btnAiAskAgain.addEventListener('click', () => {
      this.cancelAiAutoResumeCountdown();
      this.inputAiQuestion.value = '';
      if (isVoiceInputSupported()) {
        this.startAiVoiceDictation(true);
      } else {
        this.inputAiQuestion.focus();
      }
    });

    this.btnAiResumeBook.addEventListener('click', () => {
      this.resumeBookFromAiOverlay();
    });

    this.inputAiQuestion.addEventListener('input', () => {
      this.cancelAiAutoResumeCountdown();
      if (!this.inputAiQuestion.value.trim()) {
        this.aiQuestionWasDictated = false;
      }
    });

    this.aiQuestionForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.cancelAiAutoResumeCountdown();
      if (this.voiceInput.isListening) {
        this.voiceInput.abort();
        this.resetAiMicUi();
      }
      const q = this.inputAiQuestion.value.trim();
      if (!q || !this.aiCurrentPassage) return;
      const speakReply = this.aiQuestionWasDictated || Boolean(this.pendingResumeBookTts);
      this.aiQuestionWasDictated = false;
      this.inputAiQuestion.value = '';
      if (speakReply) {
        this.tts.prepareAudioGesture();
      }
      this.setActiveAiModeChip('explain');
      void this.runAiExplanation('ask', q, speakReply);
    });

    document.getElementById('btn-ai-copy')!.addEventListener('click', () => {
      if (!this.aiCurrentAnswer) return;
      void navigator.clipboard
        .writeText(this.aiCurrentAnswer)
        .then(() => this.showToast(t('aiCopiedToast')))
        .catch(() => undefined);
    });

    this.btnAiListen.addEventListener('click', () => {
      if (this.tts.currentState === 'playing' || this.tts.currentState === 'loading') {
        this.tts.stop();
        return;
      }
      if (!this.aiCurrentAnswer) return;
      void this.tts.speakStandaloneText(this.aiCurrentAnswer);
    });

    document.addEventListener('selectionchange', () => {
      this.scheduleSelectionCheck();
    });
    this.readerScroll.addEventListener('mouseup', () => {
      if (this.highlighterMode) {
        window.setTimeout(() => {
          const sel = window.getSelection();
          if (!sel || sel.isCollapsed) return;
          const text = sel.toString().replace(/\s+/g, ' ').trim();
          const anchor = sel.anchorNode;
          const insideReader = Boolean(
            anchor &&
              this.readerScroll.contains(anchor.nodeType === 1 ? anchor : anchor.parentNode)
          );
          if (insideReader && text.length >= 2) {
            this.addHighlightForActiveBook(text, this.highlighterColor);
            sel.removeAllRanges();
            this.hideSelectionExplainPill();
          }
        }, 20);
        return;
      }
      this.scheduleSelectionCheck();
    });
    this.readerScroll.addEventListener('touchend', () => {
      if (!this.highlighterMode) {
        this.scheduleSelectionCheck();
      }
    });

    this.btnTranslatePt.addEventListener('click', () => {
      void this.translateActiveBookToPortuguese();
    });
    this.toggleLiveTranslate.addEventListener('change', () => {
      void this.handleLiveTranslateToggle();
    });
    this.btnTranslateCancel.addEventListener('click', () => {
      this.translateAbort?.abort();
    });

    document.getElementById('btn-sign-pdf')!.addEventListener('click', () => {
      if (this.activeBookFormat !== 'pdf') return;
      void this.ensureSigner().then((s) =>
        s.open(this.reader.page, this.pdfEngine.numPages, this.activeBookName)
      );
    });

    document.getElementById('btn-sheet-sign-pdf')!.addEventListener('click', () => {
      if (this.activeBookFormat !== 'pdf') return;
      this.appearance.close();
      void this.ensureSigner().then((s) =>
        s.open(this.reader.page, this.pdfEngine.numPages, this.activeBookName)
      );
    });

    document.getElementById('btn-crop-page')!.addEventListener('click', () => {
      if (this.activeBookFormat !== 'pdf') return;
      void this.ensureCropper().then((c) =>
        c.open(this.reader.page, this.pdfEngine.numPages, this.activeBookName)
      );
    });

    document.getElementById('btn-sheet-crop-page')!.addEventListener('click', () => {
      if (this.activeBookFormat !== 'pdf') return;
      this.appearance.close();
      void this.ensureCropper().then((c) =>
        c.open(this.reader.page, this.pdfEngine.numPages, this.activeBookName)
      );
    });

    document.getElementById('btn-fullscreen')!.addEventListener('click', () => {
      void this.toggleFullscreen();
    });

    document.getElementById('btn-zoom-out')!.addEventListener('click', () => {
      if (this.activeBookFormat !== 'pdf') return;
      if (this.appearance.current.readingEngine === 'reflow' && !this.reader.isVisualReflowPage) {
        this.appearance.adjustFontSize(-1);
        this.showToast(`${this.appearance.current.fontSize}px`);
      } else {
        this.reader.zoomPdf(0.85);
      }
    });
    document.getElementById('btn-zoom-in')!.addEventListener('click', () => {
      if (this.activeBookFormat !== 'pdf') return;
      if (this.appearance.current.readingEngine === 'reflow' && !this.reader.isVisualReflowPage) {
        this.appearance.adjustFontSize(1);
        this.showToast(`${this.appearance.current.fontSize}px`);
      } else {
        this.reader.zoomPdf(1.18);
      }
    });
    document.getElementById('btn-zoom-reset')!.addEventListener('click', () => {
      if (this.activeBookFormat !== 'pdf') return;
      this.reader.resetZoom();
      this.showToast(t('zoomFitToast'));
    });

    document.getElementById('b-btn-size-down')!.addEventListener('click', () => {
      const useFontSize =
        this.activeBookFormat === 'word' ||
        this.activeBookFormat === 'epub' ||
        (this.appearance.current.readingEngine === 'reflow' && !this.reader.isVisualReflowPage);
      if (useFontSize) {
        this.appearance.adjustFontSize(-1);
        this.showToast(`${this.appearance.current.fontSize}px`);
      } else {
        this.reader.zoomPdf(0.85);
      }
    });
    document.getElementById('b-btn-size-up')!.addEventListener('click', () => {
      const useFontSize =
        this.activeBookFormat === 'word' ||
        this.activeBookFormat === 'epub' ||
        (this.appearance.current.readingEngine === 'reflow' && !this.reader.isVisualReflowPage);
      if (useFontSize) {
        this.appearance.adjustFontSize(1);
        this.showToast(`${this.appearance.current.fontSize}px`);
      } else {
        this.reader.zoomPdf(1.18);
      }
    });
    document.getElementById('b-btn-page-jump')!.addEventListener('click', () => {
      const total = this.reader.total;
      if (!total) return;
      const raw = window.prompt(t('jumpPrompt', { total }), String(this.reader.page));
      if (!raw) return;
      const num = Number(raw.trim());
      if (Number.isFinite(num) && num >= 1 && num <= total) {
        void this.reader.goToPage(num);
      }
    });

    const btnBrandMenu = document.getElementById('btn-brand-menu')!;
    const brandMenuPanel = document.getElementById('brand-menu-panel')!;
    const brandMenuBackdrop = document.getElementById('brand-menu-backdrop')!;

    const closeBrandMenu = () => {
      brandMenuPanel.hidden = true;
      brandMenuBackdrop.hidden = true;
      btnBrandMenu.setAttribute('aria-expanded', 'false');
    };

    btnBrandMenu.addEventListener('click', () => {
      const opening = brandMenuPanel.hidden;
      brandMenuPanel.hidden = !opening;
      brandMenuBackdrop.hidden = !opening;
      btnBrandMenu.setAttribute('aria-expanded', String(opening));
    });
    brandMenuBackdrop.addEventListener('click', closeBrandMenu);

    // PWA Install prompt + modal (Folio menu on desktop & mobile + shared link view)
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e as BeforeInstallPromptEvent;
      this.syncShareUi();
    });

    window.addEventListener('appinstalled', () => {
      this.deferredInstallPrompt = null;
      if (this.sharedOnlyMode) {
        void this.ensureSharedBookArchivedOffline();
      }
      this.syncShareUi();
    });

    document.getElementById('btn-install-app-menu')!.addEventListener('click', () => {
      closeBrandMenu();
      void this.triggerInstallAppFlow();
    });

    const closeInstall = () => {
      this.installModal.hidden = true;
      this.installBackdrop.hidden = true;
    };
    document.getElementById('btn-install-close')!.addEventListener('click', closeInstall);
    this.installBackdrop.addEventListener('click', closeInstall);

    // Google Drive Modal
    const openDriveModal = () => {
      closeBrandMenu();
      this.syncDriveUi();
      this.driveModal.hidden = false;
      this.driveBackdrop.hidden = false;
    };
    const closeDriveModal = () => {
      this.driveModal.hidden = true;
      this.driveBackdrop.hidden = true;
    };
    // Folio Pro modal & plan triggers
    const closeProModal = () => {
      this.proModal.hidden = true;
      this.proBackdrop.hidden = true;
    };
    this.btnProPlanOpen.addEventListener('click', () => {
      this.appearance.close();
      this.openProModal();
    });
    document.getElementById('btn-pro-close')!.addEventListener('click', closeProModal);
    this.proBackdrop.addEventListener('click', closeProModal);
    document.getElementById('btn-pro-subscribe')!.addEventListener('click', () => {
      void (async () => {
        const res = await this.proAccess.purchaseLifetime();
        if (res === 'purchased') {
          this.syncProUi();
          closeProModal();
          this.showToast(t('proUnlockedToast'));
        } else if (res === 'unavailable') {
          this.showToast(t('proPlayStoreSoonToast'));
        }
      })();
    });
    document.getElementById('btn-pro-restore')!.addEventListener('click', () => {
      void (async () => {
        const status = await this.proAccess.restorePurchases(
          this.driveSync.getAccessToken() || undefined
        );
        this.syncProUi();
        if (status === 'pro') {
          closeProModal();
          this.showToast(t('proUnlockedToast'));
        } else {
          this.showToast(t('proNoPurchaseToast'));
        }
      })();
    });
    this.btnProToggleSim.addEventListener('click', () => {
      this.proAccess.setSimulateFree(!this.proAccess.isSimulatingFree);
      this.syncProUi();
      closeProModal();
    });

    this.btnDriveSync.addEventListener('click', openDriveModal);
    document.getElementById('btn-drive-close')!.addEventListener('click', closeDriveModal);
    this.driveBackdrop.addEventListener('click', closeDriveModal);

    this.inputDriveClientId.addEventListener('change', () => {
      this.driveSync.setClientId(this.inputDriveClientId.value);
    });

    this.btnDriveConnect.addEventListener('click', async () => {
      if (!this.driveSync.hasEnvClientId()) {
        this.driveSync.setClientId(this.inputDriveClientId.value);
      }
      if (!this.driveSync.getClientId()) {
        this.showToast(t('driveNeedClientIdToast'));
        this.inputDriveClientId.focus();
        return;
      }
      try {
        this.driveBtnLabel.textContent = t('driveSyncing');
        await this.driveSync.connect();
        const googleToken = this.driveSync.getAccessToken();
        if (googleToken) {
          void activateOwnerSession(googleToken).then((status) => {
            if (status === 'ok') {
              this.proAccess.setOwnerVerified(true);
              this.syncProUi();
            }
          });
        }
        this.syncDriveUi();
        await this.runFullDriveSync();
        closeDriveModal();
      } catch {
        this.syncDriveUi();
        this.showToast(t('driveErrorToast'));
      }
    });

    this.btnDriveSyncNow.addEventListener('click', async () => {
      await this.runFullDriveSync();
    });

    this.btnDriveDisconnect.addEventListener('click', () => {
      this.driveSync.disconnect();
      void clearOwnerSession();
      this.proAccess.setOwnerVerified(false);
      this.syncProUi();
      this.syncDriveUi();
      closeDriveModal();
    });

    // Drag & Drop multi-format
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      if (e.dataTransfer?.types.includes('Files')) {
        dragDepth++;
        this.dropOverlay.hidden = false;
      }
    });
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) this.dropOverlay.hidden = true;
    });
    window.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      this.dropOverlay.hidden = true;
      const files = Array.from(e.dataTransfer?.files ?? []).filter(
        (f) => detectDocFormat(f.name, f.type) !== null
      );
      if (files.length > 0) {
        void this.importFiles(files);
      } else if ((e.dataTransfer?.files?.length ?? 0) > 0) {
        this.showToast(t('unsupportedFormatToast'));
      }
    });

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && this.activeBookId) {
        e.preventDefault();
        void this.saveActiveDocumentAs();
        return;
      }
      if (e.key !== 'Escape') return;
      if (!brandMenuPanel.hidden) {
        closeBrandMenu();
      } else if (!this.driveModal.hidden) {
        closeDriveModal();
      } else if (!this.installModal.hidden) {
        closeInstall();
      } else if (!this.aiPanel.hidden) {
        this.closeAiExplainPanel();
      } else if (this.appearance.isOpen()) {
        this.appearance.close();
      } else if (this.search.isOpen()) {
        this.search.close();
      } else if (this.sidebar.isOpen()) {
        this.sidebar.close();
      }
    });
  }

  private syncDriveUi(): void {
    const connected = this.driveSync.isConnected();
    const hasEnv = this.driveSync.hasEnvClientId();

    this.btnDriveSync.classList.toggle('connected', connected);
    this.driveBtnLabel.textContent = connected ? t('driveConnected') : t('driveBtn');

    this.driveStatusBox.hidden = !connected;
    this.driveConnectedEmail.textContent =
      this.driveSync.getUserEmail() || t('driveConnected');

    this.driveClientIdBox.hidden = connected || hasEnv;
    if (!hasEnv) {
      this.inputDriveClientId.value = this.driveSync.getClientId();
    }

    this.btnDriveConnect.hidden = connected;
    this.btnDriveSyncNow.hidden = !connected;
    this.btnDriveDisconnect.hidden = !connected;
  }

  private async attemptDriveAutoReconnect(): Promise<void> {
    if (!this.driveSync.shouldAutoReconnect()) return;
    this.driveBtnLabel.textContent = t('driveReconnectingLabel');
    try {
      const ok = await this.driveSync.trySilentConnect();
      if (ok) {
        const token = this.driveSync.getAccessToken();
        if (token) {
          void activateOwnerSession(token).then((status) => {
            if (status === 'ok') {
              this.proAccess.setOwnerVerified(true);
              this.syncProUi();
            }
          });
        }
        this.syncDriveUi();
        await this.runFullDriveSync(true);
      }
    } catch {
      // Silent reconnect failed; restore Drive UI in finally
    } finally {
      this.syncDriveUi();
    }
  }

  private collectAllLocalHighlights(): Record<string, BookHighlight[]> {
    const out: Record<string, BookHighlight[]> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith('folio.progress.v1.')) continue;
        const bookId = key.slice('folio.progress.v1.'.length);
        const prog = loadBookProgress(bookId);
        if (prog.highlights && prog.highlights.length > 0) {
          out[bookId] = prog.highlights;
        }
      }
    } catch {
      // ignore
    }
    return out;
  }

  private scheduleMetadataSync(): void {
    if (!this.driveSync.isConnected()) return;
    if (this.metadataSyncTimer) window.clearTimeout(this.metadataSyncTimer);
    this.metadataSyncTimer = window.setTimeout(() => {
      this.metadataSyncTimer = null;
      void this.driveSync.syncMetadata(
        loadLibraryFolders(),
        this.collectAllLocalHighlights(),
        undefined,
        loadDeletedHighlights()
      );
    }, 1500);
  }

  private syncTtsSleepChips(minutes: number): void {
    document.querySelectorAll<HTMLButtonElement>('[data-tts-sleep]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.ttsSleep || 0) === minutes);
    });
  }

  private syncTtsSleepUi(remainingSec: number | null): void {
    if (!remainingSec || remainingSec <= 0) {
      this.btnTtsBarSleep.textContent = 'Timer';
      this.btnTtsBarSleep.classList.remove('active');
      this.syncTtsSleepChips(0);
      return;
    }
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    this.btnTtsBarSleep.textContent = mins > 0 ? `${mins}m` : `${secs}s`;
    this.btnTtsBarSleep.classList.add('active');
  }

  private async runFullDriveSync(silent = false): Promise<void> {
    if (!this.driveSync.isConnected() || this.driveSyncInFlight) return;
    this.driveSyncInFlight = true;
    this.driveBtnLabel.textContent = t('driveSyncing');
    try {
      const localBooks = await listArchivedBooks();
      const foldersState = loadLibraryFolders();
      const result = await this.driveSync.syncLibrary(
        localBooks,
        (id) => getArchivedBook(id),
        async (name, mime, buffer, driveFileId, lastPage, markedPage, folderName) => {
          const fmt = detectDocFormat(name, mime);
          if (!fmt) return;
          const id = buildBookId(name, buffer.byteLength);
          if (this.driveSync.isPendingDelete(id, driveFileId, name)) return;
          if (folderName) {
            assignBookFolder(id, folderName);
          }
          await this.archiveDocument(
            id,
            name,
            buffer.byteLength,
            fmt,
            buffer,
            false,
            driveFileId,
            lastPage,
            markedPage
          );
        },
        async (localId, driveFileId) => {
          await setBookDriveFileId(localId, driveFileId);
        },
        (localId) => foldersState.assignments[localId] ?? null,
        async (localId) => {
          await deleteArchivedBook(localId);
          assignBookFolder(localId, null);
          if (getLastActiveBookId() === localId) {
            setLastActiveBookId(null);
          }
        },
        async (localId, remoteLastPage, remoteMarkedPage, remoteUpdatedAt) => {
          const localProg = loadBookProgress(localId);
          const localUpdatedAt = localProg.updatedAt ?? 0;
          const remoteIsNewer =
            remoteUpdatedAt > 0
              ? remoteUpdatedAt > localUpdatedAt + 2000
              : remoteLastPage > localProg.lastPage ||
                (remoteMarkedPage !== null && remoteMarkedPage !== localProg.markedPage);

          if (
            remoteIsNewer &&
            (remoteLastPage !== localProg.lastPage || remoteMarkedPage !== localProg.markedPage)
          ) {
            const updated: BookProgress = {
              ...localProg,
              lastPage: remoteLastPage,
              markedPage: remoteMarkedPage,
              updatedAt: remoteUpdatedAt || Date.now()
            };
            saveBookProgress(localId, updated, true);
            await updateBookProgressInDb(localId, remoteLastPage, remoteMarkedPage);
            if (this.activeBookId === localId) {
              this.activeProgress.lastPage = remoteLastPage;
              this.activeProgress.markedPage = remoteMarkedPage;
              this.activeProgress.updatedAt = updated.updatedAt;
              if (this.reader.page === 1 && remoteLastPage > 1) {
                void this.reader.goToPage(remoteLastPage);
                this.showToast(t('driveProgressSyncedToast', { page: remoteLastPage }));
              }
            }
            return { syncedRemote: true };
          }

          const localIsNewer =
            localUpdatedAt > remoteUpdatedAt + 2000 &&
            (localProg.lastPage !== remoteLastPage || localProg.markedPage !== remoteMarkedPage);
          if (localIsNewer) {
            return { pushedLocal: true };
          }
          return {};
        }
      );

      for (const discovered of result.discoveredFolders) {
        addLibraryFolder(discovered);
      }

      const updatedLocalBooks = await listArchivedBooks();
      const mergedMeta = await this.driveSync.syncMetadata(
        loadLibraryFolders(),
        this.collectAllLocalHighlights(),
        updatedLocalBooks,
        loadDeletedHighlights()
      );
      if (mergedMeta) {
        saveLibraryFolders({
          folders: mergedMeta.folders,
          assignments: mergedMeta.assignments
        });
        saveDeletedHighlights(mergedMeta.deletedHighlights ?? []);
        const allBookIds = new Set<string>([
          ...updatedLocalBooks.map((b) => b.id),
          ...Object.keys(mergedMeta.highlights)
        ]);
        for (const bookId of allBookIds) {
          const hls = mergedMeta.highlights[bookId] ?? [];
          const prog = loadBookProgress(bookId);
          const prevJson = JSON.stringify(prog.highlights ?? []);
          const nextJson = JSON.stringify(hls);
          if (prevJson !== nextJson) {
            prog.highlights = hls;
            saveBookProgress(bookId, prog);
          }
          if (this.activeBookId === bookId) {
            this.activeProgress.highlights = hls;
            this.sidebar.updateHighlights(hls);
            this.syncHighlighterDockUi();
            this.reader.refreshCurrentReflowHighlights();
          }
        }
      }

      this.lastDriveSyncAt = Date.now();
      if (
        !silent ||
        result.downloaded > 0 ||
        result.uploaded > 0 ||
        result.removedLocal > 0 ||
        result.progressSynced > 0
      ) {
        this.showToast(
          silent
            ? t('driveAutoSyncToast')
            : t('driveSyncedToast', { down: result.downloaded, up: result.uploaded })
        );
      }
      await this.refreshLibrary();
    } catch {
      if (!silent) {
        this.showToast(t('driveErrorToast'));
      }
    } finally {
      this.driveSyncInFlight = false;
      this.syncDriveUi();
    }
  }

  private setupOsLaunchIntegrations(): void {
    if (window.launchQueue?.setConsumer) {
      window.launchQueue.setConsumer((params) => {
        if (!params.files?.length) return;
        void (async () => {
          const files: File[] = [];
          for (const handle of params.files) {
            try {
              files.push(await handle.getFile());
            } catch {
              // ignore
            }
          }
          if (files.length > 0) {
            await this.openLocalFilesDirect(files);
          }
        })();
      });
    }

    if (window.location.search.includes('shared=1')) {
      void this.consumeSharedInbox();
    }

    if (window.location.search.includes('android_open=1')) {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // ignore
      }
      this.showToast(t('loadingPdf'));
    }

    if (this.isNativeAndroidReader || window.location.search.includes('native_reader=1')) {
      this.libraryView.hidden = true;
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // ignore
      }
      window.__folioLoadNativeFile = () => {
        void this.loadFileFromNativeAndroidReader();
      };
      if (this.isNativeAndroidReader) {
        void this.loadFileFromNativeAndroidReader();
      }
    }

    this.setupAndroidTwaBridge();
  }

  private async loadFileFromNativeAndroidReader(): Promise<void> {
    const bridge = window.FolioNativeReader;
    if (!bridge?.getFileMetaJson) return;

    this.libraryView.hidden = true;
    this.showToast(t('loadingPdf'));

    try {
      const rawMeta = bridge.getFileMetaJson();
      if (!rawMeta) {
        this.showToast(t('loadError'));
        return;
      }
      const meta = JSON.parse(rawMeta) as {
        name?: string;
        mime?: string;
        totalChunks?: number;
      };
      const name = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : 'documento.pdf';
      const mime = typeof meta.mime === 'string' && meta.mime.trim() ? meta.mime.trim() : 'application/pdf';
      const totalChunks = typeof meta.totalChunks === 'number' && meta.totalChunks > 0 ? meta.totalChunks : 1;

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      for (let i = 0; i < totalChunks; i += 1) {
        const b64 = bridge.getFileChunkBase64(i);
        const bytes = b64 ? decodeBase64ToBytes(b64) : new Uint8Array(0);
        chunks.push(bytes);
        totalBytes += bytes.byteLength;
      }

      const combined = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.byteLength;
      }

      const file = new File([combined.buffer], name, { type: mime });
      await this.openLocalFilesDirect([file]);
    } catch {
      this.showToast(t('loadError'));
    }
  }

  private setupAndroidTwaBridge(): void {
    const bridge = window.__folioAndroidBridge;
    if (!bridge) return;

    interface IncomingTransfer {
      id: string;
      name: string;
      mime: string;
      totalChunks: number;
      chunks: Array<Uint8Array | undefined>;
      received: number;
    }

    const transfers = new Map<string, IncomingTransfer>();

    const handleMessage = (raw: unknown, port: MessagePort | null): void => {
      let msg: Record<string, unknown> | null = null;
      if (typeof raw === 'string') {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            msg = parsed as Record<string, unknown>;
          }
        } catch {
          return;
        }
      } else if (raw && typeof raw === 'object') {
        msg = raw as Record<string, unknown>;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'folio_file_start') {
        const id = typeof msg.id === 'string' ? msg.id : '';
        const name = typeof msg.name === 'string' ? msg.name : 'documento.pdf';
        const mime = typeof msg.mime === 'string' ? msg.mime : 'application/octet-stream';
        const totalChunks = typeof msg.totalChunks === 'number' && msg.totalChunks >= 0 ? msg.totalChunks : 0;
        if (!id) return;
        transfers.set(id, {
          id,
          name,
          mime,
          totalChunks,
          chunks: new Array<Uint8Array | undefined>(totalChunks),
          received: 0
        });
        this.showToast(t('loadingPdf'));
        return;
      }

      if (msg.type === 'folio_file_chunk') {
        const id = typeof msg.id === 'string' ? msg.id : '';
        const index = typeof msg.index === 'number' ? msg.index : -1;
        const data = typeof msg.data === 'string' ? msg.data : '';
        const transfer = transfers.get(id);
        if (!transfer || index < 0 || index >= transfer.totalChunks) return;
        try {
          if (!transfer.chunks[index]) {
            transfer.received += 1;
          }
          transfer.chunks[index] = decodeBase64ToBytes(data);
        } catch {
          transfers.delete(id);
          this.showToast(t('loadError'));
        }
        return;
      }

      if (msg.type === 'folio_file_end') {
        const id = typeof msg.id === 'string' ? msg.id : '';
        const transfer = transfers.get(id);
        if (!transfer) return;
        transfers.delete(id);

        let totalBytes = 0;
        for (let i = 0; i < transfer.totalChunks; i += 1) {
          const chunk = transfer.chunks[i];
          if (!chunk) {
            this.showToast(t('loadError'));
            return;
          }
          totalBytes += chunk.byteLength;
        }

        const combined = new Uint8Array(totalBytes);
        let offset = 0;
        for (let i = 0; i < transfer.totalChunks; i += 1) {
          const chunk = transfer.chunks[i]!;
          combined.set(chunk, offset);
          offset += chunk.byteLength;
        }

        const file = new File([combined.buffer], transfer.name, {
          type: transfer.mime || 'application/octet-stream'
        });

        try {
          port?.postMessage(`folio_received:${id}`);
        } catch {
          // ignore
        }

        void this.openLocalFilesDirect([file]);
      }
    };

    bridge.handler = handleMessage;
    if (bridge.queue.length > 0) {
      const pending = bridge.queue.splice(0, bridge.queue.length);
      for (const item of pending) {
        handleMessage(item, bridge.port);
      }
    }
    if (bridge.port) {
      try {
        bridge.port.postMessage('folio_ready');
      } catch {
        // ignore
      }
    }
  }

  private async consumeSharedInbox(): Promise<void> {
    try {
      window.history.replaceState({}, '', window.location.pathname);
      if (typeof caches === 'undefined') return;
      const inbox = await caches.open('folio-shared-inbox');
      const keys = await inbox.keys();
      if (keys.length === 0) return;

      const files: File[] = [];
      for (const req of keys) {
        const res = await inbox.match(req);
        if (res) {
          const rawName = res.headers.get('X-Filename');
          const name = rawName ? decodeURIComponent(rawName) : 'documento';
          const type = res.headers.get('Content-Type') || '';
          const buf = await res.arrayBuffer();
          files.push(new File([buf], name, { type }));
        }
        await inbox.delete(req);
      }
      if (files.length > 0) {
        await this.openLocalFilesDirect(files);
      }
    } catch {
      // ignore
    }
  }

  private async openLocalFilesDirect(files: File[]): Promise<void> {
    let targetFile: File | null = null;
    let targetFormat: DocFormat | null = null;

    for (const file of files) {
      const fmt = detectDocFormat(file.name, file.type);
      if (fmt) {
        targetFile = file;
        targetFormat = fmt;
        break;
      }
    }

    if (!targetFile || !targetFormat) {
      this.showToast(t('unsupportedFormatToast'));
      return;
    }

    try {
      const buffer = await targetFile.arrayBuffer();
      const id = buildBookId(targetFile.name, targetFile.size);
      const existing = await getArchivedBook(id);

      if (existing) {
        this.sharedOnlyMode = false;
        this.sharedRecord = null;
        this.quickLocalMode = false;
        this.quickLocalRecord = null;
        document.body.classList.remove('shared-book-mode', 'quick-local-mode');
        await this.openStoredRecord(existing, false);
        return;
      }

      const now = Date.now();
      const record: StoredBook = {
        id,
        name: targetFile.name,
        size: targetFile.size,
        numPages: 1,
        addedAt: now,
        lastOpened: now,
        lastPage: 1,
        markedPage: null,
        coverDataUrl: null,
        format: targetFormat,
        data: buffer
      };

      this.sharedOnlyMode = false;
      this.sharedRecord = null;
      this.quickLocalMode = true;
      this.quickLocalRecord = record;
      document.body.classList.remove('shared-book-mode');
      document.body.classList.add('quick-local-mode');

      await this.openStoredRecord(record, true);
      this.showToast(t('quickOpenedToast'));
    } catch {
      this.showToast(t('loadError'));
    }
  }

  private async importFiles(files: File[]): Promise<void> {
    let importedCount = 0;
    for (const file of files) {
      const format = detectDocFormat(file.name, file.type);
      if (!format) {
        this.showToast(t('unsupportedFormatToast'));
        continue;
      }
      try {
        const buffer = await file.arrayBuffer();
        const id = buildBookId(file.name, file.size);
        await this.archiveDocument(
          id,
          file.name,
          file.size,
          format,
          buffer,
          files.length === 1
        );
        importedCount++;
      } catch {
        this.showToast(t('loadError'));
      }
    }

    if (files.length > 1 && importedCount > 0) {
      await this.refreshLibrary();
      this.showToast(t('bookArchivedToast', { name: formatDisplayTitle(files[0].name) }));
    }
  }

  private async archiveDocument(
    id: string,
    name: string,
    size: number,
    format: DocFormat,
    buffer: ArrayBuffer,
    openNow: boolean,
    remoteDriveId?: string,
    remoteLastPage?: number,
    remoteMarkedPage?: number | null,
    overrideCoverDataUrl?: string | null
  ): Promise<void> {
    const existing = await getArchivedBook(id);
    const progress = loadBookProgress(id);
    const now = Date.now();

    let numPages = 1;
    let coverDataUrl: string | null = overrideCoverDataUrl ?? existing?.coverDataUrl ?? null;
    let subtitle = existing?.subtitle;
    let isNfe = existing?.isNfe;
    let excerpt = existing?.excerpt;

    if (format === 'pdf') {
      const tempEngine = new PdfEngine();
      try {
        numPages = await tempEngine.loadFromBuffer(buffer);
        if (!overrideCoverDataUrl) {
          coverDataUrl = (await tempEngine.renderCoverThumbnail(1, 360)) ?? coverDataUrl;
        }
      } finally {
        await tempEngine.destroy();
      }
    } else if (format === 'epub') {
      const { extractEpubDocument } = await import('./docEngines/epubEngine');
      const meta = await extractEpubDocument(buffer);
      subtitle = meta.author || meta.title || undefined;
      excerpt = meta.excerpt;
      coverDataUrl = overrideCoverDataUrl ?? meta.coverDataUrl ?? coverDataUrl;
      numPages = Math.max(1, Math.ceil(meta.blocks.length / 8));
    } else if (format === 'xml') {
      const { inspectXmlMetadata } = await import('./docEngines/xmlEngine');
      const meta = inspectXmlMetadata(buffer);
      isNfe = meta.isNfe;
      subtitle = meta.subtitle;
      excerpt = meta.excerpt;
      numPages = 1;
    } else if (format === 'word') {
      const { extractWordDocument } = await import('./docEngines/wordEngine');
      const meta = await extractWordDocument(buffer);
      subtitle = meta.subtitle;
      excerpt = meta.excerpt;
      numPages = meta.estimatedPages;
    } else if (format === 'excel') {
      const { inspectExcelMetadata } = await import('./docEngines/excelEngine');
      const meta = await inspectExcelMetadata(buffer);
      subtitle = meta.subtitle;
      excerpt = meta.excerpt;
      numPages = Math.max(1, meta.sheetNames.length);
    }

    const record: StoredBook = {
      id,
      name,
      size,
      numPages,
      addedAt: existing?.addedAt ?? now,
      lastOpened: now,
      lastPage: remoteLastPage ?? existing?.lastPage ?? progress.lastPage,
      markedPage:
        remoteMarkedPage !== undefined
          ? remoteMarkedPage
          : (existing?.markedPage ?? progress.markedPage),
      coverDataUrl,
      format,
      subtitle,
      isNfe,
      excerpt,
      driveFileId: remoteDriveId ?? existing?.driveFileId,
      data: buffer
    };

    await saveArchivedBook(record);

    // Automatic backup to user's connected Google Drive
    if (!remoteDriveId) {
      this.driveSync.clearPendingDelete(record.id, record.name);
      const canUpload =
        this.driveSync.isConnected() ||
        (this.driveSync.shouldAutoReconnect() && (await this.driveSync.trySilentConnect()));
      if (canUpload) {
        this.syncDriveUi();
        const folderName = loadLibraryFolders().assignments[record.id] ?? null;
        void this.driveSync.uploadDocument(record, folderName).then(async (driveId) => {
          if (driveId) {
            record.driveFileId = driveId;
            if (this.activeBookId === record.id) {
              this.activeDriveFileId = driveId;
            }
            await setBookDriveFileId(record.id, driveId);
            const latestFolder = loadLibraryFolders().assignments[record.id] ?? null;
            if (latestFolder && latestFolder !== folderName) {
              void this.driveSync.moveFileToFolder(driveId, latestFolder);
            }
            this.showToast(t('driveUploadedToast'));
            if (this.libraryView && !this.libraryView.hidden) {
              void this.refreshLibrary();
            }
          }
        });
      }
      if (!existing && !this.getEffectiveBookFolder(record.id, loadLibraryFolders())) {
        void this.autoCategorizeBookFolder(record);
      }
    }

    if (openNow) {
      await this.openStoredRecord(record);
    } else {
      await this.refreshLibrary();
    }
  }

  private async openArchivedById(id: string): Promise<void> {
    const record = await getArchivedBook(id);
    if (!record) return;
    await this.openStoredRecord(record);
  }

  private async openStoredRecord(record: StoredBook, ephemeral = false): Promise<void> {
    const format: DocFormat = record.format ?? 'pdf';
    const progress = ephemeral
      ? { lastPage: 1, markedPage: null, bookmarks: [] }
      : loadBookProgress(record.id);
    const resumePage = ephemeral
      ? 1
      : (record.markedPage ?? progress.markedPage ?? record.lastPage ?? progress.lastPage ?? 1);

    if (!ephemeral) {
      this.showToast(t('loadingPdf'));
    }
    this.cleanupStructuredViewer();

    try {
      this.activeBookId = record.id;
      this.activeBookName = record.name;
      this.activeBookFormat = format;
      this.activeBookCover = record.coverDataUrl ?? null;
      this.activeDriveFileId = ephemeral ? undefined : record.driveFileId;
      this.syncTtsMediaMetadata();
      this.cancelLivePrefetch();
      this.tts.stop();
      this.closeAiExplainPanel();
      this.hideSelectionExplainPill();
      this.hideHighlightActionPill();
      this.setHighlighterMode(false);
      this.liveTranslateEnabled = false;
      this.toggleLiveTranslate.checked = false;
      if (!ephemeral) {
        setLastActiveBookId(record.id);
      }

      this.activeProgress = {
        ...progress,
        lastPage: resumePage
      };
      this.syncHighlighterDockUi();

      this.appearance.setActiveFormat(format);
      this.docMeta.hidden = false;
      this.docTitle.textContent = formatDisplayTitle(record.name);

      document.querySelectorAll<HTMLElement>('.library-only').forEach((el) => (el.hidden = true));
      document.querySelectorAll<HTMLElement>('.reader-only').forEach((el) => (el.hidden = false));

      this.libraryView.hidden = true;
      this.appearanceBtnLabel.textContent = t('aaButton');
      this.syncShareUi();

      if (format === 'pdf') {
        const numPages = await this.pdfEngine.loadFromBuffer(record.data);
        const clampedResume = Math.max(1, Math.min(numPages, resumePage));
        const settings = this.appearance.current;

        document.body.classList.add('reading-mode');
        document.body.classList.remove('immersive');
        this.readerScroll.hidden = false;
        this.docViewerHost.hidden = true;
        this.progressTrack.hidden = false;
        document.querySelectorAll<HTMLElement>('.book-reader-only').forEach((el) => (el.hidden = false));
        document.querySelectorAll<HTMLElement>('.pdf-only').forEach((el) => (el.hidden = false));

        await this.reader.openDocument(
          numPages,
          clampedResume,
          settings.viewMode,
          settings.zoomMode,
          settings.customScale
        );

        await this.sidebar.loadDocument(
          numPages,
          this.activeProgress.bookmarks,
          this.activeProgress.markedPage,
          clampedResume,
          this.activeProgress.highlights ?? []
        );
      } else if (format === 'epub') {
        const { extractEpubDocument } = await import('./docEngines/epubEngine');
        const extracted = await extractEpubDocument(record.data);
        document.body.classList.add('reading-mode');
        document.body.classList.remove('immersive');
        this.readerScroll.hidden = false;
        this.docViewerHost.hidden = true;
        this.progressTrack.hidden = false;
        document.querySelectorAll<HTMLElement>('.book-reader-only').forEach((el) => (el.hidden = false));
        document.querySelectorAll<HTMLElement>('.pdf-only').forEach((el) => (el.hidden = true));
        document.getElementById('btn-sidebar')!.hidden = false;

        const epubPages = this.reader.openWordDocument(extracted.blocks, resumePage);
        if (extracted.title) {
          this.docTitle.textContent = extracted.title;
        }
        const outlineNodes = extracted.outline.map((entry) => ({
          title: entry.title,
          page: this.reader.getWordOutlinePageForBlockIndex(entry.blockIndex),
          children: []
        }));
        this.sidebar.loadCustomOutline(
          outlineNodes,
          epubPages,
          this.activeProgress.bookmarks,
          this.activeProgress.markedPage,
          resumePage,
          this.activeProgress.highlights ?? []
        );
      } else if (format === 'word') {
        const { extractWordDocument } = await import('./docEngines/wordEngine');
        const extracted = await extractWordDocument(record.data);
        document.body.classList.add('reading-mode');
        document.body.classList.remove('immersive');
        this.readerScroll.hidden = false;
        this.docViewerHost.hidden = true;
        this.progressTrack.hidden = false;
        document.querySelectorAll<HTMLElement>('.book-reader-only').forEach((el) => (el.hidden = false));
        document.querySelectorAll<HTMLElement>('.pdf-only').forEach((el) => (el.hidden = true));
        document.getElementById('btn-sidebar')!.hidden = false;

        const wordPages = this.reader.openWordDocument(extracted.blocks, resumePage);
        this.sidebar.loadCustomOutline(
          [],
          wordPages,
          this.activeProgress.bookmarks,
          this.activeProgress.markedPage,
          resumePage,
          this.activeProgress.highlights ?? []
        );
      } else if (format === 'xml') {
        document.body.classList.add('reading-mode');
        document.body.classList.remove('immersive');
        this.readerScroll.hidden = true;
        this.docViewerHost.hidden = false;
        this.progressTrack.hidden = true;
        document.querySelectorAll<HTMLElement>('.book-reader-only').forEach((el) => (el.hidden = true));
        document.querySelectorAll<HTMLElement>('.pdf-only').forEach((el) => (el.hidden = true));

        const { renderXmlViewer } = await import('./docEngines/xmlEngine');
        const viewer = renderXmlViewer(this.docViewerHost, record.data, (msg) =>
          this.showToast(msg)
        );
        this.activeStructuredCleanup = viewer.cleanup;
        if (!this.isEphemeralMode) {
          void updateBookProgressInDb(record.id, 1);
        }
      } else if (format === 'excel') {
        document.body.classList.add('reading-mode');
        document.body.classList.remove('immersive');
        this.readerScroll.hidden = true;
        this.docViewerHost.hidden = false;
        this.progressTrack.hidden = true;
        document.querySelectorAll<HTMLElement>('.book-reader-only').forEach((el) => (el.hidden = true));
        document.querySelectorAll<HTMLElement>('.pdf-only').forEach((el) => (el.hidden = true));

        const startSheetIdx = Math.max(0, (resumePage || 1) - 1);
        const { renderExcelViewer } = await import('./docEngines/excelEngine');
        const viewer = await renderExcelViewer(
          this.docViewerHost,
          record.data,
          startSheetIdx,
          (sheetIdx) => {
            if (this.isEphemeralMode) return;
            const pageNum = sheetIdx + 1;
            this.activeProgress.lastPage = pageNum;
            saveBookProgress(record.id, this.activeProgress);
            void updateBookProgressInDb(record.id, pageNum);
            this.queueDriveProgressSync(pageNum, this.activeProgress.markedPage);
          }
        );
        this.activeStructuredCleanup = viewer.cleanup;
        if (!this.isEphemeralMode) {
          void updateBookProgressInDb(record.id, startSheetIdx + 1);
        }
      }
    } catch {
      this.showToast(t('loadError'));
      if (!this.sharedOnlyMode) {
        this.closeBookToLibrary();
      }
    }
  }

  private isStandaloneApp(): boolean {
    const mediaStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = Boolean((navigator as { standalone?: boolean }).standalone);
    return mediaStandalone || iosStandalone;
  }

  private async ensureSharedBookArchivedOffline(): Promise<void> {
    if (!this.sharedRecord) return;
    const record = this.sharedRecord;
    try {
      const existing = await getArchivedBook(record.id);
      if (existing) {
        setLastActiveBookId(record.id);
        return;
      }

      let coverDataUrl = record.coverDataUrl;
      let numPages = Math.max(1, this.reader.total || record.numPages || 1);
      if ((record.format ?? 'pdf') === 'pdf' && !coverDataUrl) {
        coverDataUrl = await this.pdfEngine.renderCoverThumbnail(1, 360);
        numPages = Math.max(1, this.pdfEngine.numPages || numPages);
        if (coverDataUrl && this.activeBookId === record.id) {
          this.activeBookCover = coverDataUrl;
          this.syncTtsMediaMetadata();
        }
      }

      const toStore: StoredBook = {
        ...record,
        numPages,
        lastPage: Math.max(1, this.reader.page || 1),
        coverDataUrl
      };
      await saveArchivedBook(toStore);
      setLastActiveBookId(toStore.id);
    } catch {
      // Ignore storage quota errors
    }
  }

  private async triggerInstallAppFlow(): Promise<void> {
    this.appearance.close();
    if (this.sharedOnlyMode) {
      void this.ensureSharedBookArchivedOffline();
    }

    if (this.deferredInstallPrompt) {
      await this.deferredInstallPrompt.prompt();
      const choice = await this.deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        this.deferredInstallPrompt = null;
        this.syncShareUi();
      }
      return;
    }

    this.installModal.hidden = false;
    this.installBackdrop.hidden = false;
  }

  private syncShareUi(): void {
    if (!this.activeBookId) {
      this.sharedBrandPill.hidden = true;
      this.btnSharedInstall.hidden = !this.sharedOnlyMode || this.isStandaloneApp();
      this.btnSaveLocalQuick.hidden = true;
      this.shareSection.hidden = true;
      this.btnShareActiveBook.hidden = true;
      this.btnSheetSharedInstall.hidden = true;
      this.btnSaveSharedBook.hidden = true;
      this.btnSheetSaveAs.hidden = true;
      return;
    }

    this.shareSection.hidden = false;
    this.btnSheetSaveAs.hidden = false;
    if (this.sharedOnlyMode) {
      const canOfferInstall = !this.isStandaloneApp();
      this.sharedBrandPill.hidden = false;
      this.btnSharedInstall.hidden = !canOfferInstall;
      this.btnSaveLocalQuick.hidden = true;
      this.btnShareActiveBook.hidden = true;
      this.btnSheetSharedInstall.hidden = !canOfferInstall;
      this.btnSaveSharedBook.hidden = false;
    } else if (this.quickLocalMode) {
      this.sharedBrandPill.hidden = true;
      this.btnSharedInstall.hidden = true;
      this.btnSaveLocalQuick.hidden = this.isNativeAndroidReader;
      this.btnShareActiveBook.hidden = true;
      this.btnSheetSharedInstall.hidden = true;
      this.btnSaveSharedBook.hidden = this.isNativeAndroidReader;
    } else {
      this.sharedBrandPill.hidden = true;
      this.btnSharedInstall.hidden = true;
      this.btnSaveLocalQuick.hidden = true;
      this.btnShareActiveBook.hidden = false;
      this.btnSheetSharedInstall.hidden = true;
      this.btnSaveSharedBook.hidden = true;
    }
  }

  private async getActiveDocumentBuffer(): Promise<ArrayBuffer | null> {
    if (!this.activeBookId) return null;
    if (
      this.quickLocalRecord &&
      this.quickLocalRecord.id === this.activeBookId &&
      this.quickLocalRecord.data?.byteLength
    ) {
      return this.quickLocalRecord.data;
    }
    if (
      this.sharedRecord &&
      this.sharedRecord.id === this.activeBookId &&
      this.sharedRecord.data?.byteLength
    ) {
      return this.sharedRecord.data;
    }
    const stored = await getArchivedBook(this.activeBookId);
    return stored?.data?.byteLength ? stored.data : null;
  }

  private async saveBytesWithPickerOrDownload(
    bytes: Uint8Array,
    suggestedName: string,
    mime: string,
    description: string,
    ext: string
  ): Promise<void> {
    if (typeof window.showSaveFilePicker === 'function') {
      let handle: SaveFileHandleLike | null = null;
      try {
        handle = await window.showSaveFilePicker({
          suggestedName,
          types: [{ description, accept: { [mime]: [ext] } }]
        });
      } catch (err) {
        if ((err as { name?: string } | null)?.name === 'AbortError') return;
        handle = null;
      }
      if (handle) {
        const blob = new Blob([bytes.slice().buffer], { type: mime });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        this.showToast(t('saveAsSavedToast', { name: handle.name || suggestedName }));
        return;
      }
    }

    const blob = new Blob([bytes.slice().buffer], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = suggestedName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    this.showToast(t('saveAsSavedToast', { name: suggestedName }));
  }

  private addHighlightForActiveBook(
    text: string,
    color: HighlightColor,
    note?: string,
    pageOverride?: number
  ): void {
    if (!this.activeBookId) return;
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 600);
    if (clean.length < 2) return;

    const targetPage = Math.max(1, pageOverride ?? this.reader.page ?? 1);
    const existingList = this.activeProgress.highlights ?? [];
    const norm = clean.toLowerCase();
    const existingIdx = existingList.findIndex(
      (h) => h.page === targetPage && h.text.replace(/\s+/g, ' ').trim().toLowerCase() === norm
    );

    let next: BookHighlight[];
    if (existingIdx !== -1) {
      next = existingList.map((item, idx) =>
        idx === existingIdx
          ? {
              ...item,
              color,
              note: note !== undefined ? note.trim() || undefined : item.note
            }
          : item
      );
    } else {
      const hl: BookHighlight = {
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        page: targetPage,
        text: clean,
        color,
        note: note?.trim() || undefined,
        createdAt: Date.now()
      };
      next = [...existingList, hl];
    }

    this.activeProgress.highlights = next;
    if (!this.isEphemeralMode) {
      saveBookProgress(this.activeBookId, this.activeProgress);
      this.scheduleMetadataSync();
    }
    this.sidebar.updateHighlights(next);
    this.syncHighlighterDockUi();
    this.reader.refreshCurrentReflowHighlights();
    this.showToast(note ? t('hlNoteSavedToast') : t('hlSavedToast'));
  }

  private updateHighlightColor(id: string, color: HighlightColor): void {
    if (!this.activeBookId) return;
    const next = (this.activeProgress.highlights ?? []).map((item) =>
      item.id === id ? { ...item, color } : item
    );
    this.activeProgress.highlights = next;
    if (!this.isEphemeralMode) {
      saveBookProgress(this.activeBookId, this.activeProgress);
      this.scheduleMetadataSync();
    }
    this.sidebar.updateHighlights(next);
    this.syncHighlighterDockUi();
    this.reader.refreshCurrentReflowHighlights();
    this.showToast(t('hlSavedToast'));
  }

  private setHighlighterMode(active: boolean, showToastOnEnable = false): void {
    this.highlighterMode = active;
    this.btnHighlighterMode.classList.toggle('active', active);
    this.btnHighlighterMode.setAttribute('aria-pressed', String(active));
    this.highlighterDock.hidden = !active;
    this.reader.setHighlighterMode(active, this.highlighterColor);
    this.syncHighlighterDockUi();
    if (active) {
      this.hideHighlightActionPill();
      this.hideSelectionExplainPill();
      if (showToastOnEnable) {
        this.showToast(t('hlModeOnToast'));
      }
    }
  }

  private syncHighlighterDockUi(): void {
    const count = (this.activeProgress.highlights ?? []).length;
    this.btnHlDockList.textContent = t('hlListCountBtn', { count });
    this.highlighterDock
      .querySelectorAll<HTMLButtonElement>('[data-dock-color]')
      .forEach((btn) => {
        btn.classList.toggle('is-selected', btn.dataset.dockColor === this.highlighterColor);
      });
    this.reader.setHighlighterMode(this.highlighterMode, this.highlighterColor);
  }

  private openHighlightActionPill(hl: BookHighlight): void {
    this.activeEditHighlight = hl;
    this.hideSelectionExplainPill();
    this.highlightActionPill
      .querySelectorAll<HTMLButtonElement>('[data-edit-hl-color]')
      .forEach((btn) => {
        btn.classList.toggle('is-selected', btn.dataset.editHlColor === hl.color);
      });
    this.highlightActionPill.hidden = false;
  }

  private hideHighlightActionPill(): void {
    this.activeEditHighlight = null;
    this.highlightActionPill.hidden = true;
  }

  private deleteHighlightById(id: string): void {
    if (!this.activeBookId) return;
    const next = (this.activeProgress.highlights ?? []).filter((h) => h.id !== id);
    this.activeProgress.highlights = next;
    if (!this.isEphemeralMode) {
      recordDeletedHighlight(id);
      saveBookProgress(this.activeBookId, this.activeProgress);
      this.scheduleMetadataSync();
    }
    this.sidebar.updateHighlights(next);
    this.syncHighlighterDockUi();
    this.reader.refreshCurrentReflowHighlights();
    this.showToast(t('hlDeletedToast'));
  }

  private editHighlightNote(hl: BookHighlight): void {
    if (!this.activeBookId) return;
    const updated = window.prompt(t('hlNotePrompt'), hl.note ?? '');
    if (updated === null) return;
    const clean = updated.trim();
    const next = (this.activeProgress.highlights ?? []).map((item) =>
      item.id === hl.id ? { ...item, note: clean || undefined } : item
    );
    this.activeProgress.highlights = next;
    if (!this.isEphemeralMode) {
      saveBookProgress(this.activeBookId, this.activeProgress);
      this.scheduleMetadataSync();
    }
    this.sidebar.updateHighlights(next);
    this.reader.refreshCurrentReflowHighlights();
    this.showToast(t('hlNoteSavedToast'));
  }

  private exportHighlightsMarkdown(): void {
    const items = [...(this.activeProgress.highlights ?? [])].sort(
      (a, b) => a.page - b.page || a.createdAt - b.createdAt
    );
    if (!items.length) return;
    const title = formatDisplayTitle(this.activeBookName) || 'Livro';
    const lines = [`# ${title} — Grifos & Notas`, ''];
    for (const hl of items) {
      lines.push(`## Página ${hl.page}`);
      lines.push(`> ${hl.text}`);
      if (hl.note) lines.push(`\n*Nota:* ${hl.note}`);
      lines.push('');
    }
    const content = lines.join('\n');
    const bytes = new TextEncoder().encode(content);
    const safeBase = sanitizeFileName(title) || 'grifos';
    void this.saveBytesWithPickerOrDownload(
      bytes,
      `${safeBase}-grifos.md`,
      'text/markdown',
      'Markdown Notes',
      '.md'
    );
    this.showToast(t('hlExportedToast'));
  }

  private async ensureCropper(): Promise<CropController> {
    if (!this.cropper) {
      const { CropController: CropCtor } = await import('./ui/cropper');
      this.cropper = new CropCtor({
        engine: this.pdfEngine,
        onToast: (msg) => this.showToast(msg)
      });
    }
    return this.cropper;
  }

  private async ensureSigner(): Promise<PdfSignerController> {
    if (!this.signer) {
      const { PdfSignerController: SignerCtor } = await import('./ui/pdfSigner');
      this.signer = new SignerCtor({
        engine: this.pdfEngine,
        getPdfBytes: () => this.getActiveDocumentBuffer(),
        onSaveAs: async (bytes, suggestedName) => {
          await this.saveBytesWithPickerOrDownload(
            bytes,
            suggestedName,
            'application/pdf',
            'PDF Document',
            '.pdf'
          );
        },
        onSaveToFolio: async (bytes, suggestedName) => {
          const ab = bytes.slice().buffer;
          const id = buildBookId(suggestedName, ab.byteLength);
          await this.archiveDocument(id, suggestedName, ab.byteLength, 'pdf', ab, true);
        },
        onToast: (msg) => this.showToast(msg)
      });
    }
    return this.signer;
  }

  private requirePro(feature: ProFeature): boolean {
    if (this.proAccess.isPro) return true;
    this.openProModal(feature);
    return false;
  }

  private openProModal(feature?: ProFeature): void {
    const reasonKey =
      feature === 'tts'
        ? 'proReasonTts'
        : feature === 'ai'
          ? 'proReasonAi'
          : feature === 'share'
            ? 'proReasonShare'
            : 'proReasonGeneral';
    this.proModalReason.textContent = t(reasonKey);
    this.proBackdrop.hidden = false;
    this.proModal.hidden = false;
  }

  private syncProUi(): void {
    const isPro = this.proAccess.isPro;
    const lockedIds = [
      'btn-tts-toggle',
      'btn-ai-explain',
      'btn-sheet-ai-explain',
      'btn-sheet-ai-recap',
      'btn-share-active-book',
      'btn-sel-explain',
      'btn-hl-action-explain',
      'tts-section'
    ];
    for (const id of lockedIds) {
      document.getElementById(id)?.classList.toggle('is-pro-locked', !isPro);
    }

    this.aiKeySettingsSection.hidden = !isPro;

    if (this.proAccess.source === 'owner') {
      this.proPlanStatus.textContent = t('proPlanOwnerStatus');
      this.btnProPlanOpen.textContent = t('proPlanManageBtn');
    } else if (isPro) {
      this.proPlanStatus.textContent = t('proPlanActiveStatus');
      this.btnProPlanOpen.textContent = t('proPlanManageBtn');
    } else {
      this.proPlanStatus.textContent = t('proPlanFreeStatus');
      this.btnProPlanOpen.textContent = t('proPlanUpgradeBtn');
    }

    if (this.proAccess.isOwner) {
      this.btnProToggleSim.hidden = false;
      this.btnProToggleSim.textContent = this.proAccess.isSimulatingFree
        ? t('proSimBackBtn')
        : t('proSimFreeBtn');
    } else {
      this.btnProToggleSim.hidden = true;
    }
  }

  private async openAiRecap(): Promise<void> {
    if (!this.requirePro('ai')) return;
    if (!this.activeBookId) return;
    this.showToast(t('aiRecapLoading'));
    const passage = await this.reader.getSurroundingTextForRecap(5200);
    if (!passage.trim()) {
      this.showToast(t('aiEmptySelectionToast'));
      return;
    }
    this.voiceInput.abort();
    this.resetAiMicUi();
    this.aiQuestionWasDictated = false;
    this.aiCurrentPassage = passage;
    this.aiCurrentMode = 'recap';
    this.aiCurrentAnswer = '';
    const saved = this.activeBookId ? await loadBookAiHistory(this.activeBookId) : [];
    this.aiHistory = saved;
    this.inputAiQuestion.value = '';
    this.setActiveAiModeChip('recap');
    this.aiExcerptQuote.textContent = `${passage.slice(0, 220).trim()}…`;
    this.aiKeyBox.hidden = true;
    this.aiAnswerActions.hidden = true;
    this.aiBackdrop.hidden = false;
    this.aiPanel.hidden = false;
    await this.runAiExplanation('recap');
  }

  private async saveActiveDocumentAs(): Promise<void> {
    if (!this.activeBookId) return;
    const meta = resolveSaveFileMeta(this.activeBookName || 'documento', this.activeBookFormat);

    // Path 0: Dedicated Android QuickReaderActivity native "Salvar como..." picker
    if (this.isNativeAndroidReader && typeof window.FolioNativeReader?.saveFileAs === 'function') {
      window.FolioNativeReader.saveFileAs(meta.suggestedName, meta.mime);
      return;
    }

    // Path A: Native OS "Salvar como..." dialog (Chromium Desktop / PC PWA)
    if (typeof window.showSaveFilePicker === 'function') {
      let handle: SaveFileHandleLike | null = null;
      try {
        handle = await window.showSaveFilePicker({
          suggestedName: meta.suggestedName,
          types: [
            {
              description: meta.description,
              accept: { [meta.mime]: [meta.ext] }
            }
          ]
        });
      } catch (err) {
        if ((err as { name?: string } | null)?.name === 'AbortError') {
          return;
        }
        handle = null;
      }

      if (handle) {
        try {
          const data = await this.getActiveDocumentBuffer();
          if (!data) {
            this.showToast(t('saveAsErrorToast'));
            return;
          }
          const blob = new Blob([data.slice(0)], { type: meta.mime });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          this.showToast(t('saveAsSavedToast', { name: handle.name || meta.suggestedName }));
        } catch {
          this.showToast(t('saveAsErrorToast'));
        }
        return;
      }
    }

    // Path B: Cross-platform fallback (Android APK / Mobile / Firefox / Safari)
    const entered = window.prompt(t('saveAsPrompt'), meta.suggestedName);
    if (entered === null) return;

    const cleaned = sanitizeFileName(entered) || meta.suggestedName;
    const hasKnownExt = /\.(pdf|xml|docx|xlsx|xls|csv)$/i.test(cleaned);
    const finalName = hasKnownExt ? cleaned : `${cleaned}${meta.ext}`;

    try {
      const data = await this.getActiveDocumentBuffer();
      if (!data) {
        this.showToast(t('saveAsErrorToast'));
        return;
      }
      const blob = new Blob([data.slice(0)], { type: meta.mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = finalName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      this.showToast(t('saveAsSavedToast', { name: finalName }));
    } catch {
      this.showToast(t('saveAsErrorToast'));
    }
  }

  private async shareBookById(bookId: string): Promise<void> {
    const book = await getArchivedBook(bookId);
    if (!book) return;

    if (!this.driveSync.isConnected()) {
      this.appearance.close();
      this.showToast(t('shareNeedDriveToast'));
      this.syncDriveUi();
      this.driveModal.hidden = false;
      this.driveBackdrop.hidden = false;
      return;
    }

    this.showToast(t('sharePreparingToast'));

    let driveFileId = book.driveFileId;
    if (!driveFileId) {
      const uploadedId = await this.driveSync.uploadDocument(book);
      if (!uploadedId) {
        this.showToast(t('shareErrorToast'));
        return;
      }
      driveFileId = uploadedId;
      book.driveFileId = uploadedId;
      if (this.activeBookId === book.id) {
        this.activeDriveFileId = uploadedId;
      }
      await setBookDriveFileId(book.id, uploadedId);
      if (this.libraryView && !this.libraryView.hidden) {
        void this.refreshLibrary();
      }
    }

    const ok = await this.driveSync.makeFilePublic(driveFileId);
    if (!ok) {
      this.showToast(t('shareErrorToast'));
      return;
    }

    const shareUrl = new URL('./', window.location.href);
    shareUrl.search = '';
    shareUrl.hash = '';
    shareUrl.searchParams.set('share', driveFileId);
    shareUrl.searchParams.set('name', book.name);
    const urlStr = shareUrl.toString();
    const displayTitle = formatDisplayTitle(book.name);

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: displayTitle,
          text: t('shareMessageText', { name: displayTitle }),
          url: urlStr
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(urlStr);
      this.showToast(t('shareCopiedToast'));
    } catch {
      window.prompt(t('shareBookTitle'), urlStr);
    }
  }

  private async openSharedBookFromUrl(shareId: string, shareName: string): Promise<void> {
    this.sharedOnlyMode = true;
    document.body.classList.add('shared-book-mode', 'reading-mode');
    this.libraryView.hidden = true;
    this.docViewerHost.hidden = true;
    this.progressTrack.hidden = true;
    this.readerScroll.hidden = false;

    document.querySelectorAll<HTMLElement>('.library-only').forEach((el) => (el.hidden = true));
    document.querySelectorAll<HTMLElement>('.reader-only').forEach((el) => (el.hidden = false));
    document.querySelectorAll<HTMLElement>('.book-reader-only').forEach((el) => (el.hidden = true));
    document.querySelectorAll<HTMLElement>('.pdf-only').forEach((el) => (el.hidden = true));
    this.sharedBrandPill.hidden = false;
    this.btnSharedInstall.hidden = this.isStandaloneApp();

    const pagesContainer = document.getElementById('pages-container')!;
    pagesContainer.innerHTML = `<div class="shared-loading-screen"><span class="reflow-translating-dot" aria-hidden="true"></span><p>${t('shareLoadingText')}</p></div>`;

    try {
      const res = await fetch(
        `./api/share?id=${encodeURIComponent(shareId)}&name=${encodeURIComponent(shareName)}`
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const buffer = await res.arrayBuffer();
      const format = detectDocFormat(shareName, res.headers.get('content-type') || '') ?? 'pdf';
      const now = Date.now();
      const record: StoredBook = {
        id: buildBookId(shareName, buffer.byteLength),
        name: shareName,
        size: buffer.byteLength,
        numPages: 1,
        addedAt: now,
        lastOpened: now,
        lastPage: 1,
        markedPage: null,
        coverDataUrl: null,
        format,
        data: buffer
      };

      this.sharedRecord = record;
      await this.openStoredRecord(record, true);
    } catch {
      pagesContainer.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'shared-loading-screen';
      const msg = document.createElement('p');
      msg.textContent = t('shareLoadErrorText');
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'cta-btn';
      openBtn.textContent = t('shareOpenFolioBtn');
      openBtn.addEventListener('click', () => {
        window.location.href = './';
      });
      box.append(msg, openBtn);
      pagesContainer.appendChild(box);
    }
  }

  private async saveCurrentSharedBookToLibrary(): Promise<void> {
    const record = this.quickLocalRecord ?? this.sharedRecord;
    if (!record) return;
    const savedPage = Math.max(1, this.reader.page || 1);
    const savedMark = this.activeProgress.markedPage;
    const wasSharedUrl = this.sharedOnlyMode;

    this.sharedOnlyMode = false;
    this.sharedRecord = null;
    this.quickLocalMode = false;
    this.quickLocalRecord = null;
    document.body.classList.remove('shared-book-mode', 'quick-local-mode');

    if (wasSharedUrl) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.search = '';
      window.history.replaceState({}, '', cleanUrl.toString());
    }

    this.appearance.close();
    await this.archiveDocument(
      record.id,
      record.name,
      record.size,
      record.format ?? 'pdf',
      record.data,
      true,
      undefined,
      savedPage,
      savedMark
    );
    this.showToast(t('shareSavedToast', { name: formatDisplayTitle(record.name) }));
  }

  private cleanupStructuredViewer(): void {
    if (this.activeStructuredCleanup) {
      this.activeStructuredCleanup();
      this.activeStructuredCleanup = null;
    }
    this.docViewerHost.innerHTML = '';
  }

  private closeBookToLibrary(): void {
    this.translateAbort?.abort();
    this.cancelLivePrefetch();
    this.cancelAiAutoResumeCountdown();
    this.pendingResumeBookTts = null;
    this.tts.stop();
    this.closeAiExplainPanel();
    this.hideSelectionExplainPill();
    this.hideHighlightActionPill();
    this.setHighlighterMode(false);
    this.liveTranslateEnabled = false;
    this.toggleLiveTranslate.checked = false;
    this.search.reset();
    this.cropper?.close();
    this.signer?.close();
    this.sidebar.clear();
    this.appearance.close();
    this.appearance.setActiveFormat(null);
    this.reader.clear();
    this.cleanupStructuredViewer();
    void this.pdfEngine.destroy();

    this.activeBookId = null;
    this.activeBookName = '';
    this.activeBookFormat = null;
    this.activeBookCover = null;
    this.activeDriveFileId = undefined;
    this.sharedOnlyMode = false;
    this.sharedRecord = null;
    this.quickLocalMode = false;
    this.quickLocalRecord = null;
    document.body.classList.remove(
      'reading-mode',
      'immersive',
      'shared-book-mode',
      'quick-local-mode',
      'tts-bar-docked'
    );
    this.syncShareUi();
    this.libraryView.hidden = false;
    this.readerScroll.hidden = true;
    this.docViewerHost.hidden = true;
    this.progressTrack.hidden = true;
    this.docMeta.hidden = true;

    document.querySelectorAll<HTMLElement>('.library-only').forEach((el) => (el.hidden = false));
    document.querySelectorAll<HTMLElement>('.reader-only').forEach((el) => (el.hidden = true));

    this.appearanceBtnLabel.textContent = t('paperButton');
    void this.refreshLibrary();
  }

  private syncTtsUi(state: TtsState): void {
    const isPlaying = state === 'playing' || state === 'loading';
    const isActive = state !== 'idle';

    this.btnTtsToggle.classList.toggle('is-playing', isPlaying);
    this.btnTtsToggle.setAttribute('aria-pressed', String(isPlaying));
    this.ttsMiniBar.hidden = !isActive;
    this.ttsMiniBar.classList.toggle('is-collapsed', this.ttsBarCollapsed);
    document.body.classList.toggle('tts-bar-docked', isActive && !this.ttsBarCollapsed);
    const collapseLabel = this.ttsBarCollapsed ? t('ttsExpandTitle') : t('ttsCollapseTitle');
    this.btnTtsBarCollapse.setAttribute('aria-expanded', String(!this.ttsBarCollapsed));
    this.btnTtsBarCollapse.title = collapseLabel;
    this.btnTtsBarCollapse.setAttribute('aria-label', collapseLabel);
    this.ttsBarPlayLabel.textContent =
      state === 'loading'
        ? t('ttsLoadingBtn')
        : state === 'playing'
          ? t('ttsPauseBtn')
          : t('ttsPlayBtn');
    this.btnAiListen.classList.toggle('is-playing', isPlaying);
    this.btnAiListen.textContent =
      state === 'loading'
        ? t('ttsLoadingBtn')
        : state === 'playing'
          ? t('ttsStopBtn')
          : t('aiListenBtn');
    this.btnTtsBarRate.textContent = `${this.tts.rate}x`;
    this.syncTtsSpeedChips(this.tts.rate);
    this.syncTtsBilingualChips(this.tts.bilingualMode);
  }

  private syncTtsSpeedChips(rate: number): void {
    document.querySelectorAll<HTMLButtonElement>('[data-tts-rate]').forEach((btn) => {
      const val = Number(btn.dataset.ttsRate);
      btn.classList.toggle('active', Math.abs(val - rate) < 0.05);
    });
  }

  private syncTtsBilingualChips(mode: TtsBilingualMode): void {
    document.querySelectorAll<HTMLButtonElement>('[data-tts-bilingual]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.ttsBilingual === mode);
    });
    this.rowLiveTranslate.classList.toggle('is-bilingual-locked', mode !== 'off');
  }

  private async translateTextForBilingualAudio(
    text: string,
    direction: TranslationDirection,
    signal?: AbortSignal
  ): Promise<string> {
    if (direction === 'en-to-pt' && this.liveTranslateEnabled) {
      return text;
    }

    const cacheKey = `${direction}:${text}`;
    const cached = this.bilingualAudioCache.get(cacheKey);
    if (cached) return cached;

    if (!hasCachedTranslator(direction)) {
      this.showToast(t('ttsBilingualPreparingToast'));
    }

    try {
      const session = await createLocalTranslator(direction, () => undefined, signal);
      const translated = await translatePlainText(text, session, signal, 'interactive');
      const result = translated || text;
      if (this.bilingualAudioCache.size >= 400) {
        const oldestKey = this.bilingualAudioCache.keys().next().value;
        if (oldestKey !== undefined) {
          this.bilingualAudioCache.delete(oldestKey);
        }
      }
      this.bilingualAudioCache.set(cacheKey, result);
      return result;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        throw err;
      }
      return text;
    }
  }

  private populateTtsVoices(): void {
    if (!this.ttsVoiceSelect) return;
    const locale = getLocale();
    const storedLocal = LOCAL_NEURAL_VOICES.filter((v) => this.storedLocalVoiceIds.has(v.id));
    const effective = this.tts.getEffectiveVoiceURI(locale);
    const isAllowed =
      effective.startsWith('edge:') ||
      (effective.startsWith('gemini:') && this.tts.isGeminiEnabled) ||
      (effective.startsWith('local:') && storedLocal.some((v) => v.voiceURI === effective));
    const selectedUri = isAllowed ? effective : getDefaultEdgeVoiceURI(locale);

    this.ttsVoiceSelect.innerHTML = '';

    const appendGroup = (label: string, items: readonly { voiceURI: string; name: string }[]) => {
      if (items.length === 0) return;
      const group = document.createElement('optgroup');
      group.label = label;
      for (const v of items) {
        const opt = document.createElement('option');
        opt.value = v.voiceURI;
        opt.textContent = v.name;
        if (v.voiceURI === selectedUri) {
          opt.selected = true;
        }
        group.appendChild(opt);
      }
      this.ttsVoiceSelect.appendChild(group);
    };

    appendGroup(t('ttsGroupEdge'), EDGE_NEURAL_VOICES);
    appendGroup(t('ttsGroupGemini'), GEMINI_NEURAL_VOICES);
    if (storedLocal.length > 0) {
      appendGroup(t('ttsGroupLocalNeural'), storedLocal);
    }
  }

  private async ensureNeuralVoiceBeforePlay(): Promise<boolean> {
    if (this.storedLocalVoiceIds.size === 0 && isLocalNeuralTtsSupported()) {
      const ids = await getStoredLocalVoiceIds();
      this.storedLocalVoiceIds = new Set(ids);
    }

    const locale = getLocale();
    const effective = this.tts.getEffectiveVoiceURI(locale);
    if (effective.startsWith('edge:')) {
      return true;
    }
    if (effective.startsWith('gemini:') && this.tts.isGeminiEnabled) {
      const key = await getSavedGeminiKey();
      if (key && looksLikeGeminiKey(key)) {
        return true;
      }
    }
    if (
      effective.startsWith('local:') &&
      this.storedLocalVoiceIds.has(effective.slice('local:'.length))
    ) {
      return true;
    }

    const defaultEdge = getDefaultEdgeVoiceURI(locale);
    this.tts.setVoice(defaultEdge);
    this.toggleGeminiTts.checked = false;
    this.populateTtsVoices();
    this.renderLocalVoicesManager();
    return true;
  }

  private renderLocalVoicesManager(): void {
    if (!this.localVoicesList) return;
    if (!isLocalNeuralTtsSupported()) {
      this.localVoicesBlock.hidden = true;
      return;
    }
    this.localVoicesBlock.hidden = false;
    this.localVoicesList.innerHTML = '';

    const effective = this.tts.getEffectiveVoiceURI(getLocale());

    for (const voice of LOCAL_NEURAL_VOICES) {
      const row = document.createElement('div');
      row.className = 'local-voice-row';

      const meta = document.createElement('div');
      meta.className = 'local-voice-meta';
      const nameEl = document.createElement('strong');
      nameEl.textContent = voice.name;
      const sizeEl = document.createElement('span');
      sizeEl.textContent = `${voice.lang} · ${voice.sizeLabel}`;
      meta.append(nameEl, sizeEl);

      const pct = this.downloadingLocalVoices.get(voice.id);
      if (pct !== undefined) {
        const bar = document.createElement('div');
        bar.className = 'local-voice-progress-bar';
        const fill = document.createElement('div');
        fill.className = 'local-voice-progress-fill';
        fill.style.width = `${pct}%`;
        bar.appendChild(fill);
        meta.appendChild(bar);
      }

      const actions = document.createElement('div');
      actions.className = 'local-voice-actions';

      if (pct !== undefined) {
        const busy = document.createElement('span');
        busy.className = 'local-voice-active-pill';
        busy.textContent = t('ttsLocalDownloading', { pct });
        actions.appendChild(busy);
      } else if (this.storedLocalVoiceIds.has(voice.id)) {
        if (effective === voice.voiceURI) {
          const active = document.createElement('span');
          active.className = 'local-voice-active-pill';
          active.textContent = t('ttsLocalActiveBadge');
          actions.appendChild(active);
        } else {
          const useBtn = document.createElement('button');
          useBtn.type = 'button';
          useBtn.className = 'secondary-btn small';
          useBtn.textContent = t('ttsLocalUseBtn');
          useBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!this.requirePro('tts')) return;
            this.tts.setVoice(voice.voiceURI);
            this.toggleGeminiTts.checked = false;
            this.populateTtsVoices();
            this.renderLocalVoicesManager();
            this.showToast(t('ttsVoiceChangedToast', { name: voice.name }));
          });
          actions.appendChild(useBtn);
        }

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'local-voice-remove-btn';
        rmBtn.textContent = '×';
        rmBtn.title = t('ttsLocalRemoveAria');
        rmBtn.setAttribute('aria-label', t('ttsLocalRemoveAria'));
        rmBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          void (async () => {
            await removeLocalVoice(voice.id);
            this.storedLocalVoiceIds.delete(voice.id);
            if (this.tts.getEffectiveVoiceURI(getLocale()) === voice.voiceURI) {
              const fallbackLocal = LOCAL_NEURAL_VOICES.find((v) => this.storedLocalVoiceIds.has(v.id));
              if (fallbackLocal) {
                this.tts.setVoice(fallbackLocal.voiceURI);
              } else {
                this.tts.setVoice(getDefaultEdgeVoiceURI(getLocale()));
              }
            }
            this.populateTtsVoices();
            this.renderLocalVoicesManager();
            this.showToast(t('ttsLocalRemovedToast', { name: voice.name }));
          })();
        });
        actions.appendChild(rmBtn);
      } else {
        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'secondary-btn small';
        dlBtn.textContent = t('ttsLocalDownloadBtn');
        dlBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!this.requirePro('tts')) return;
          void (async () => {
            this.downloadingLocalVoices.set(voice.id, 1);
            this.renderLocalVoicesManager();
            try {
              await downloadLocalVoice(voice.id, (p) => {
                this.downloadingLocalVoices.set(voice.id, p);
                this.renderLocalVoicesManager();
              });
              const updated = await getStoredLocalVoiceIds();
              this.storedLocalVoiceIds = new Set(updated);
              this.storedLocalVoiceIds.add(voice.id);
              this.downloadingLocalVoices.delete(voice.id);
              this.tts.setVoice(voice.voiceURI);
              this.populateTtsVoices();
              this.renderLocalVoicesManager();
              this.showToast(t('ttsLocalDownloadedToast', { name: voice.name }));
            } catch {
              this.downloadingLocalVoices.delete(voice.id);
              this.renderLocalVoicesManager();
              this.showToast(t('ttsLocalErrorToast'));
            }
          })();
        });
        actions.appendChild(dlBtn);
      }

      row.append(meta, actions);
      this.localVoicesList.appendChild(row);
    }
  }

  private scheduleSelectionCheck(): void {
    if (this.selectionDebounceTimer !== null) {
      window.clearTimeout(this.selectionDebounceTimer);
    }
    this.selectionDebounceTimer = window.setTimeout(() => {
      this.selectionDebounceTimer = null;
      this.updateSelectionPillFromBrowser();
    }, 180);
  }

  private updateSelectionPillFromBrowser(): void {
    if (
      !this.activeBookId ||
      (this.activeBookFormat !== 'pdf' &&
        this.activeBookFormat !== 'word' &&
        this.activeBookFormat !== 'epub') ||
      !this.aiPanel.hidden ||
      !this.dictModal.hidden
    ) {
      this.hideSelectionExplainPill();
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      this.hideSelectionExplainPill();
      return;
    }

    const text = sel.toString().replace(/\s+/g, ' ').trim();
    const anchor = sel.anchorNode;
    const insideReader = Boolean(
      anchor &&
        this.readerScroll.contains(anchor.nodeType === 1 ? anchor : anchor.parentNode)
    );

    if (!insideReader || text.length < 2) {
      this.hideSelectionExplainPill();
      return;
    }

    this.hideHighlightActionPill();
    this.pendingSelectionText = text.slice(0, 4500);
    this.selectionExplainPill.hidden = false;
  }

  private hideSelectionExplainPill(): void {
    this.pendingSelectionText = '';
    this.selectionExplainPill.hidden = true;
  }

  private setActiveAiModeChip(mode: ExplainMode): void {
    document.querySelectorAll<HTMLButtonElement>('[data-ai-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.aiMode === mode);
    });
  }

  private async openAiExplainForSelectionOrPage(preferSelection: boolean): Promise<void> {
    if (!this.requirePro('ai')) return;
    if (
      this.activeBookFormat !== 'pdf' &&
      this.activeBookFormat !== 'word' &&
      this.activeBookFormat !== 'epub'
    )
      return;

    const selText = window.getSelection()?.toString().replace(/\s+/g, ' ').trim() || '';
    if (selText.length >= 2) {
      this.hideSelectionExplainPill();
      await this.openAiExplainPanel(selText, true);
      return;
    }

    if (preferSelection && this.pendingSelectionText.length >= 2) {
      const passage = this.pendingSelectionText;
      this.hideSelectionExplainPill();
      await this.openAiExplainPanel(passage, true);
      return;
    }

    const pageText = (await this.reader.getCurrentPagePlainText()).trim();
    if (!pageText) {
      this.showToast(t('aiEmptySelectionToast'));
      return;
    }
    await this.openAiExplainPanel(pageText, !preferSelection);
  }

  private resetAiMicUi(): void {
    this.btnAiMic.classList.remove('is-listening');
    this.btnAiMic.setAttribute('aria-pressed', 'false');
    this.aiMicStatus.hidden = true;
  }

  private cancelAiAutoResumeCountdown(): void {
    if (this.aiAutoResumeTimer !== null) {
      window.clearInterval(this.aiAutoResumeTimer);
      this.aiAutoResumeTimer = null;
    }
    this.aiAutoResumeSec = 0;
    this.syncAiResumeBanner();
  }

  private syncAiResumeBanner(): void {
    if (!this.pendingResumeBookTts) {
      this.aiResumeBanner.hidden = true;
      return;
    }
    this.aiResumeBanner.hidden = false;
    this.aiResumeText.textContent =
      this.aiAutoResumeSec > 0
        ? t('aiResumeCountdownLabel', { sec: this.aiAutoResumeSec })
        : t('aiResumePausedLabel');
  }

  private startAiAutoResumeCountdown(): void {
    this.cancelAiAutoResumeCountdown();
    if (!this.pendingResumeBookTts || this.aiPanel.hidden) return;
    this.aiAutoResumeSec = 3;
    this.syncAiResumeBanner();
    this.aiAutoResumeTimer = window.setInterval(() => {
      this.aiAutoResumeSec -= 1;
      if (this.aiAutoResumeSec <= 0) {
        this.resumeBookFromAiOverlay();
        return;
      }
      this.syncAiResumeBanner();
    }, 1000);
  }

  private resumeBookFromAiOverlay(): void {
    const snap = this.pendingResumeBookTts;
    this.pendingResumeBookTts = null;
    this.cancelAiAutoResumeCountdown();
    this.closeAiExplainPanel();
    if (snap) {
      this.tts.restoreAndResumeBookSession(snap);
    }
  }

  private startAiVoiceDictation(autoSubmitOnEnd: boolean): void {
    if (!isVoiceInputSupported()) {
      this.showToast(t('aiMicUnsupportedToast'));
      return;
    }
    this.cancelAiAutoResumeCountdown();
    this.tts.stop();
    this.tts.prepareAudioGesture();
    const lang = getLocale() === 'en' ? 'en-US' : 'pt-BR';

    this.voiceInput.start(
      lang,
      autoSubmitOnEnd ? '' : this.inputAiQuestion.value,
      {
        onStart: () => {
          this.btnAiMic.classList.add('is-listening');
          this.btnAiMic.setAttribute('aria-pressed', 'true');
          const labelSpan = this.aiMicStatus.querySelector<HTMLElement>('span:last-child');
          if (labelSpan) {
            labelSpan.textContent = autoSubmitOnEnd
              ? t('ttsMicAutoSendStatus')
              : t('aiMicListeningText');
          }
          this.aiMicStatus.hidden = false;
        },
        onTranscript: (text) => {
          this.inputAiQuestion.value = text;
          this.aiQuestionWasDictated = Boolean(text.trim());
          this.inputAiQuestion.scrollLeft = this.inputAiQuestion.scrollWidth;
        },
        onEnd: () => {
          this.resetAiMicUi();
          if (autoSubmitOnEnd && !this.aiPanel.hidden) {
            const q = this.inputAiQuestion.value.trim();
            if (q && this.aiCurrentPassage) {
              this.inputAiQuestion.value = '';
              this.aiQuestionWasDictated = false;
              this.tts.prepareAudioGesture();
              this.setActiveAiModeChip('explain');
              void this.runAiExplanation('ask', q, true);
            }
          }
        },
        onError: (code) => {
          this.resetAiMicUi();
          if (code === 'permission_denied') {
            this.showToast(t('aiMicDeniedToast'));
          } else if (code === 'no_speech') {
            this.showToast(t('aiMicNoSpeechToast'));
          } else if (code === 'no_mic') {
            this.showToast(t('aiMicNoMicToast'));
          } else if (code === 'unsupported') {
            this.showToast(t('aiMicUnsupportedToast'));
          } else {
            this.showToast(t('aiMicErrorToast'));
          }
        }
      },
      autoSubmitOnEnd ? { autoStopSilenceMs: 1600 } : undefined
    );
  }

  private async interruptTtsAndAskAi(): Promise<void> {
    if (!this.requirePro('ai')) return;
    if (
      this.activeBookFormat !== 'pdf' &&
      this.activeBookFormat !== 'word' &&
      this.activeBookFormat !== 'epub'
    ) {
      return;
    }

    const snapshot = this.tts.captureBookSession();
    const ctx = this.tts.getCurrentContext();
    this.tts.prepareAudioGesture();
    this.tts.pause();

    const passage =
      ctx?.surroundingContext || (await this.reader.getCurrentPagePlainText()).trim();
    if (!passage) {
      this.showToast(t('aiEmptySelectionToast'));
      return;
    }

    this.pendingResumeBookTts = snapshot;
    await this.openAiExplainPanel(passage, false);
    this.syncAiResumeBanner();

    const key = await getSavedGeminiKey();
    if (!key || !looksLikeGeminiKey(key)) {
      this.aiKeyBox.hidden = false;
      this.inputAiKey.value = key;
      this.inputAiKey.focus();
      this.showToast(t('aiNeedAuthToSendToast'));
      return;
    }

    if (isVoiceInputSupported()) {
      this.startAiVoiceDictation(true);
    } else {
      this.inputAiQuestion.focus();
    }
  }

  private async openAiExplainPanel(passage: string, forceExplain = true): Promise<void> {
    if (!this.requirePro('ai')) return;
    this.voiceInput.abort();
    this.resetAiMicUi();
    this.aiQuestionWasDictated = false;
    this.aiCurrentPassage = passage.slice(0, 4500);
    this.aiCurrentMode = 'explain';
    this.aiCurrentAnswer = '';
    const saved = this.activeBookId ? await loadBookAiHistory(this.activeBookId) : [];
    this.aiHistory = saved;
    this.btnAiClearHistory.hidden = saved.length === 0;
    this.inputAiQuestion.value = '';
    this.setActiveAiModeChip('explain');

    const preview =
      this.aiCurrentPassage.length > 240
        ? `${this.aiCurrentPassage.slice(0, 240).trim()}…`
        : this.aiCurrentPassage;
    this.aiExcerptQuote.textContent = preview;
    this.aiKeyBox.hidden = true;
    this.aiAnswerActions.hidden = true;

    this.aiBackdrop.hidden = false;
    this.aiPanel.hidden = false;
    this.syncAiResumeBanner();

    if (!forceExplain && saved.length > 0) {
      this.aiCurrentAnswer =
        [...saved].reverse().find((m) => m.role === 'assistant')?.content ?? '';
      this.renderAiConversation(false);
      this.aiAnswerActions.hidden = !this.aiCurrentAnswer;
      return;
    }

    await this.runAiExplanation('explain');
  }

  private closeAiExplainPanel(): void {
    this.cancelAiAutoResumeCountdown();
    this.voiceInput.abort();
    this.resetAiMicUi();
    this.aiQuestionWasDictated = false;
    this.aiAbort?.abort();
    this.aiAbort = null;
    this.aiBackdrop.hidden = true;
    this.aiPanel.hidden = true;
    const snap = this.pendingResumeBookTts;
    this.pendingResumeBookTts = null;
    this.syncAiResumeBanner();
    if (snap) {
      this.tts.restoreBookSessionPaused(snap);
    }
  }

  private async runAiExplanation(
    mode: ExplainMode,
    question?: string,
    autoSpeakReply = false
  ): Promise<void> {
    if (!this.aiCurrentPassage) return;

    this.cancelAiAutoResumeCountdown();
    this.aiAbort?.abort();
    const controller = new AbortController();
    this.aiAbort = controller;
    this.aiCurrentMode = mode;
    this.aiCurrentAnswer = '';
    this.aiAnswerActions.hidden = true;

    const cleanQuestion = mode === 'ask' ? question?.trim() || '' : '';
    const isAsk = mode === 'ask' && cleanQuestion.length > 0;
    const priorHistory = [...this.aiHistory];
    const historyForApi = priorHistory.slice(-10);

    if (isAsk) {
      this.aiHistory.push({ role: 'user', content: cleanQuestion });
    } else if (this.aiHistory.length > 0) {
      const modeLabelMap: Record<Exclude<ExplainMode, 'ask'>, string> = {
        explain: t('aiModeExplain'),
        summary: t('aiModeSummary'),
        simplify: t('aiModeSimplify'),
        recap: t('aiModeRecap')
      };
      this.aiHistory.push({
        role: 'user',
        content: `[${modeLabelMap[mode as Exclude<ExplainMode, 'ask'>] || mode}]`
      });
    }

    this.renderAiConversation(true);

    const locale = getLocale();
    const pageInfo =
      this.reader.total > 0
        ? locale === 'en'
          ? `Page ${this.reader.page} of ${this.reader.total}`
          : `Página ${this.reader.page} de ${this.reader.total}`
        : undefined;

    try {
      const result = await requestPassageExplanation({
        passage: this.aiCurrentPassage,
        mode,
        question: cleanQuestion || undefined,
        bookTitle: formatDisplayTitle(this.activeBookName),
        pageInfo,
        history: historyForApi,
        googleAccessToken: this.driveSync.getAccessToken() || undefined,
        locale,
        signal: controller.signal
      });

      if (controller.signal.aborted) return;
      this.aiHistory.push({ role: 'assistant', content: result.explanation });
      if (this.activeBookId) {
        void saveBookAiHistory(this.activeBookId, this.aiHistory);
      }
      this.aiCurrentAnswer = result.explanation;
      this.renderAiConversation(false);
      this.aiAnswerActions.hidden = false;
      this.aiKeyBox.hidden = true;

      if (autoSpeakReply) {
        void this.tts.speakStandaloneText(result.explanation, () => {
          if (this.pendingResumeBookTts && !this.aiPanel.hidden && !this.voiceInput.isListening) {
            this.startAiAutoResumeCountdown();
          }
        });
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      this.aiHistory = priorHistory;

      if (err instanceof ExplainApiError && err.code === 'MISSING_API_KEY') {
        this.aiKeyBox.hidden = false;
        this.inputAiKey.value = await getSavedGeminiKey();
        if (isAsk) {
          this.inputAiQuestion.value = cleanQuestion;
          this.showToast(t('aiNeedAuthToSendToast'));
          this.aiKeyBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        this.renderAiConversation(false, t('aiNeedKeyHint'));
      } else if (err instanceof ExplainApiError && err.code === 'INVALID_API_KEY') {
        this.aiKeyBox.hidden = false;
        this.inputAiKey.value = await getSavedGeminiKey();
        if (isAsk) {
          this.inputAiQuestion.value = cleanQuestion;
          this.showToast(t('aiNeedAuthToSendToast'));
          this.aiKeyBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        this.renderAiConversation(false, t('aiInvalidKeyToast'));
      } else if (err instanceof ExplainApiError && err.code === 'RATE_LIMITED') {
        this.renderAiConversation(false, t('aiRateLimitedToast'));
      } else {
        this.renderAiConversation(false, t('aiErrorToast'));
      }
    } finally {
      if (this.aiAbort === controller) {
        this.aiAbort = null;
      }
    }
  }

  private async syncAiKeyUi(): Promise<void> {
    const key = await getSavedGeminiKey();
    this.inputSheetAiKey.value = key;
    this.inputAiKey.value = key;
    this.sheetAiKeyStatus.textContent = key ? t('aiKeyStatusSaved') : t('aiKeyStatusEmpty');
    this.sheetAiKeyStatus.classList.toggle('is-saved', Boolean(key));
    this.btnSheetAiKeyClear.hidden = !key;

    const isGeminiKey = Boolean(key) && looksLikeGeminiKey(key);
    if ((!isGeminiKey || !this.proAccess.isPro) && this.tts.isGeminiEnabled) {
      this.tts.setGeminiEnabled(false);
    }

    const storedLocal = LOCAL_NEURAL_VOICES.filter((v) => this.storedLocalVoiceIds.has(v.id));
    const currentVoice = this.tts.getEffectiveVoiceURI(getLocale());
    const isCurrentAllowed =
      currentVoice.startsWith('edge:') ||
      (currentVoice.startsWith('local:') && storedLocal.some((v) => v.voiceURI === currentVoice)) ||
      (currentVoice.startsWith('gemini:') && this.proAccess.isPro && isGeminiKey);
    if (!isCurrentAllowed) {
      this.tts.setVoice(getDefaultEdgeVoiceURI(getLocale()));
    }

    this.toggleGeminiTts.checked = this.proAccess.isPro && isGeminiKey && this.tts.isGeminiEnabled;
    this.populateTtsVoices();
  }

  private renderAiConversation(isLoading: boolean, statusNotice?: string): void {
    this.btnAiClearHistory.hidden = this.aiHistory.length === 0;
    this.aiAnswerBox.innerHTML = '';

    for (const turn of this.aiHistory) {
      const turnEl = document.createElement('div');
      turnEl.className = `ai-chat-turn ${turn.role === 'user' ? 'is-user' : 'is-assistant'}`;
      const paragraphs = turn.content
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (paragraphs.length === 0) {
        turnEl.textContent = turn.content;
      } else {
        for (const para of paragraphs) {
          const p = document.createElement('p');
          p.textContent = para;
          turnEl.appendChild(p);
        }
      }
      this.aiAnswerBox.appendChild(turnEl);
    }

    if (isLoading) {
      const row = document.createElement('div');
      row.className = 'ai-loading-row';
      row.innerHTML = `<span class="reflow-translating-dot" aria-hidden="true"></span><span>${t('aiLoadingText')}</span>`;
      this.aiAnswerBox.appendChild(row);
    }

    if (statusNotice) {
      const note = document.createElement('p');
      note.className = 'ai-chat-notice';
      note.textContent = statusNotice;
      this.aiAnswerBox.appendChild(note);
    }

    this.aiAnswerBox.scrollTop = this.aiAnswerBox.scrollHeight;
  }

  private queueDriveProgressSync(lastPage: number, markedPage: number | null): void {
    const driveId = this.activeDriveFileId;
    if (!driveId || !this.driveSync.isConnected()) return;
    if (this.driveProgressTimer !== null) window.clearTimeout(this.driveProgressTimer);
    this.driveProgressTimer = window.setTimeout(() => {
      void this.driveSync.syncProgressToDrive(driveId, lastPage, markedPage);
    }, 1500);
  }

  private syncZoomUi(percent: number, isCustom: boolean): void {
    const readout = document.getElementById('btn-zoom-reset');
    if (!readout) return;
    readout.textContent = `${percent}%`;
    readout.classList.toggle('is-custom', isCustom);
  }

  private syncTtsMediaMetadata(): void {
    const title = formatDisplayTitle(this.activeBookName) || 'Folio';
    const total = this.reader.total;
    const page = this.reader.page;
    const artist =
      total > 0
        ? getLocale() === 'en'
          ? `Page ${page} of ${total}`
          : `Página ${page} de ${total}`
        : 'Folio';

    this.tts.setMediaMetadata({
      title,
      artist,
      album: 'Folio',
      artworkUrl: this.activeBookCover
    });
  }

  private handlePageChange(
    page: number,
    numPages: number,
    _leafIndex = 0,
    _totalLeaves = 1
  ): void {
    this.bottomPageLabel.textContent = `${page} / ${numPages}`;
    if (this.activeBookId && page !== this.lastTrackedPage) {
      if (this.lastTrackedPage > 0) recordPageTurn();
      this.lastTrackedPage = page;
    }
    this.syncTtsMediaMetadata();

    const pct = numPages > 0 ? Math.round((page / numPages) * 100) : 0;
    this.progressBar.style.width = `${pct}%`;

    const isMarkedHere =
      this.activeProgress.markedPage === page || this.activeProgress.bookmarks.includes(page);
    this.bookmarkBtn.setAttribute('aria-pressed', String(isMarkedHere));
    this.bookmarkBtn.title = isMarkedHere ? t('markStoppedActiveTitle') : t('markStoppedTitle');

    this.sidebar.updateCurrentPage(page);

    if (this.activeBookId) {
      this.activeProgress.lastPage = page;
      if (!this.isEphemeralMode) {
        saveBookProgress(this.activeBookId, this.activeProgress);

        const bookId = this.activeBookId;
        if (this.dbSaveTimer !== null) window.clearTimeout(this.dbSaveTimer);
        this.dbSaveTimer = window.setTimeout(() => {
          void updateBookProgressInDb(bookId, page);
        }, 350);

        this.queueDriveProgressSync(page, this.activeProgress.markedPage);
      }
    }
  }

  private markCurrentPageAsStopped(): void {
    if (!this.activeBookId || this.isEphemeralMode) return;
    const page = this.reader.page;

    if (this.activeProgress.markedPage === page) {
      this.activeProgress.markedPage = null;
      this.activeProgress.bookmarks = this.activeProgress.bookmarks.filter((p) => p !== page);
      this.showToast(t('unmarkedToast', { page }));
    } else {
      this.activeProgress.markedPage = page;
      if (!this.activeProgress.bookmarks.includes(page)) {
        this.activeProgress.bookmarks.push(page);
        this.activeProgress.bookmarks.sort((a, b) => a - b);
      }
      this.showToast(t('markedToast', { page }));
    }

    saveBookProgress(this.activeBookId, this.activeProgress);
    void updateBookProgressInDb(this.activeBookId, page, this.activeProgress.markedPage);
    this.queueDriveProgressSync(page, this.activeProgress.markedPage);

    const isMarkedNow = this.activeProgress.markedPage === page;
    this.bookmarkBtn.setAttribute('aria-pressed', String(isMarkedNow));
    this.sidebar.updateBookmarks(this.activeProgress.bookmarks, this.activeProgress.markedPage);
  }

  private toggleBookmarkForPage(page: number): void {
    if (!this.activeBookId || this.isEphemeralMode) return;
    if (this.activeProgress.markedPage === page) {
      this.activeProgress.markedPage = null;
    }
    if (this.activeProgress.bookmarks.includes(page)) {
      this.activeProgress.bookmarks = this.activeProgress.bookmarks.filter((p) => p !== page);
    } else {
      this.activeProgress.bookmarks.push(page);
      this.activeProgress.bookmarks.sort((a, b) => a - b);
    }
    saveBookProgress(this.activeBookId, this.activeProgress);
    void updateBookProgressInDb(
      this.activeBookId,
      this.activeProgress.lastPage,
      this.activeProgress.markedPage
    );
    this.queueDriveProgressSync(this.activeProgress.lastPage, this.activeProgress.markedPage);
    this.sidebar.updateBookmarks(this.activeProgress.bookmarks, this.activeProgress.markedPage);
    this.bookmarkBtn.setAttribute(
      'aria-pressed',
      String(
        this.activeProgress.markedPage === this.reader.page ||
          this.activeProgress.bookmarks.includes(this.reader.page)
      )
    );
  }

  private toggleReadingEngine(): void {
    if (this.activeBookFormat !== 'pdf') return;
    const next = this.appearance.current.readingEngine === 'reflow' ? 'pdf' : 'reflow';
    this.appearance.update({ readingEngine: next });
  }

  private toggleImmersive(): void {
    // Fixed reading header stays visible at all times.
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if unsupported
    }
  }

  private purgeLegacyLiveTranslateCache(): void {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('folio.livept.v1.')) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore localStorage errors
    }
  }

  private cancelLivePrefetch(): void {
    if (this.livePrefetchTimer !== null) {
      window.clearTimeout(this.livePrefetchTimer);
      this.livePrefetchTimer = null;
    }
    this.livePrefetchAbort?.abort();
    this.livePrefetchAbort = null;
  }

  private isLiveReflowPageInstant(pageNum: number): boolean {
    if (!this.liveTranslateEnabled || !this.activeBookId || this.activeBookFormat !== 'pdf') {
      return true;
    }
    return this.getLiveBookCache(this.activeBookId).has(pageNum);
  }

  private getLiveBookCache(bookId: string): Map<number, ReflowBlock[]> {
    let bookMap = this.liveTranslateCache.get(bookId);
    if (bookMap) return bookMap;

    bookMap = new Map<number, ReflowBlock[]>();
    try {
      const raw = localStorage.getItem(`folio.livept.v2.${bookId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, ReflowBlock[]>;
        for (const [k, v] of Object.entries(parsed)) {
          const p = Number(k);
          if (Number.isFinite(p) && Array.isArray(v)) {
            bookMap.set(p, v);
          }
        }
      }
    } catch {
      // ignore corrupted or unavailable localStorage
    }
    this.liveTranslateCache.set(bookId, bookMap);
    return bookMap;
  }

  private persistLivePage(bookId: string, pageNum: number, blocks: ReflowBlock[]): void {
    const bookMap = this.getLiveBookCache(bookId);
    bookMap.set(pageNum, blocks);
    try {
      const obj: Record<string, ReflowBlock[]> = {};
      for (const [p, b] of bookMap.entries()) {
        obj[String(p)] = b;
      }
      localStorage.setItem(`folio.livept.v2.${bookId}`, JSON.stringify(obj));
    } catch {
      // Quota exceeded; keep in-memory cache intact
    }
  }

  private async translateSinglePageBlocks(
    bookId: string,
    pageNum: number,
    rawBlocks: ReflowBlock[],
    priority: TranslationPriority,
    signal?: AbortSignal
  ): Promise<ReflowBlock[]> {
    const bookMap = this.getLiveBookCache(bookId);
    const cached = bookMap.get(pageNum);
    if (cached) return cached;

    if (priority === 'prefetch') {
      const inflightKey = `${bookId}:${pageNum}`;
      const existingPromise = this.liveTranslateInflight.get(inflightKey);
      if (existingPromise) {
        return existingPromise;
      }
    }

    const inflightKey = `${bookId}:${pageNum}`;
    const task = (async (): Promise<ReflowBlock[]> => {
      const session = await createEnToPtTranslator(() => undefined, signal);
      const translated = await translateReflowBlocks(
        rawBlocks,
        session,
        () => undefined,
        signal,
        priority
      );
      if (!signal?.aborted && translated.length > 0) {
        this.persistLivePage(bookId, pageNum, translated);
      }
      return translated;
    })();

    this.liveTranslateInflight.set(inflightKey, task);
    try {
      return await task;
    } finally {
      if (this.liveTranslateInflight.get(inflightKey) === task) {
        this.liveTranslateInflight.delete(inflightKey);
      }
    }
  }

  private async resolveLiveReflowBlocks(
    pageNum: number,
    blocks: ReflowBlock[],
    signal: AbortSignal
  ): Promise<ReflowBlock[]> {
    if (
      !this.liveTranslateEnabled ||
      !this.activeBookId ||
      this.activeBookFormat !== 'pdf' ||
      blocks.length === 0
    ) {
      return blocks;
    }

    if (!this.getLiveBookCache(this.activeBookId).has(pageNum)) {
      this.cancelLivePrefetch();
    }

    try {
      return await this.translateSinglePageBlocks(
        this.activeBookId,
        pageNum,
        blocks,
        'interactive',
        signal
      );
    } catch {
      return blocks;
    }
  }

  private prefetchNextTranslatedPage(pageNum: number): void {
    if (
      !this.liveTranslateEnabled ||
      !this.activeBookId ||
      this.activeBookFormat !== 'pdf' ||
      pageNum >= this.pdfEngine.numPages
    ) {
      return;
    }

    const bookId = this.activeBookId;
    const nextPage = pageNum + 1;
    if (this.getLiveBookCache(bookId).has(nextPage)) return;

    this.cancelLivePrefetch();
    const controller = new AbortController();
    this.livePrefetchAbort = controller;

    this.livePrefetchTimer = window.setTimeout(() => {
      this.livePrefetchTimer = null;
      if (controller.signal.aborted) return;

      void this.pdfEngine
        .extractPageFlowBlocks(nextPage)
        .then((nextData) => {
          if (controller.signal.aborted || nextData.blocks.length === 0) return;
          return this.translateSinglePageBlocks(
            bookId,
            nextPage,
            nextData.blocks,
            'prefetch',
            controller.signal
          );
        })
        .catch(() => undefined);
    }, 600);
  }

  private async handleLiveTranslateToggle(): Promise<void> {
    if (this.activeBookFormat !== 'pdf') {
      this.toggleLiveTranslate.checked = false;
      return;
    }

    if (!this.toggleLiveTranslate.checked) {
      this.liveTranslateEnabled = false;
      this.cancelLivePrefetch();
      this.showToast(t('translateLiveOffToast'));
      await this.reader.reloadCurrentView();
      return;
    }

    if (this.tts.bilingualMode !== 'off') {
      this.toggleLiveTranslate.checked = false;
      this.liveTranslateEnabled = false;
      this.showToast(t('translateBlockedByBilingualToast'));
      return;
    }

    const controller = new AbortController();
    const needInitProgress = !hasCachedTranslator();
    if (needInitProgress) {
      this.translateProgressBox.hidden = false;
      this.translateProgressFill.style.width = '0%';
      this.translateStatusText.textContent = t('translatePreparing');
      this.translateAbort = controller;
    }

    try {
      await createEnToPtTranslator((progress) => {
        if (!needInitProgress) return;
        if (progress.phase === 'downloading') {
          this.translateStatusText.textContent = t('translateDownloading', {
            pct: progress.percent
          });
          this.translateProgressFill.style.width = `${progress.percent}%`;
        } else {
          this.translateStatusText.textContent = t('translatePreparing');
        }
      }, controller.signal);

      this.liveTranslateEnabled = true;
      this.appearance.close();
      this.showToast(t('translateLiveOnToast'));

      if (this.appearance.current.readingEngine !== 'reflow') {
        this.appearance.update({ readingEngine: 'reflow' });
      } else {
        await this.reader.reloadCurrentView();
      }
    } catch (err) {
      this.liveTranslateEnabled = false;
      this.toggleLiveTranslate.checked = false;
      if ((err as { name?: string })?.name === 'AbortError') {
        this.showToast(t('translateCancelledToast'));
      } else {
        this.showToast(t('translateErrorToast'));
      }
    } finally {
      if (needInitProgress) {
        this.translateAbort = null;
        this.translateProgressBox.hidden = true;
        this.translateProgressFill.style.width = '0%';
      }
    }
  }

  private async translateActiveBookToPortuguese(): Promise<void> {
    if (this.translateAbort || !this.activeBookId) return;
    if (
      this.activeBookFormat !== 'pdf' &&
      this.activeBookFormat !== 'word' &&
      this.activeBookFormat !== 'epub'
    )
      return;

    this.cancelLivePrefetch();

    const sourceId = this.activeBookId;
    const sourceFormat = this.activeBookFormat;
    const baseTitle = formatDisplayTitle(this.activeBookName) || 'Documento';

    const controller = new AbortController();
    this.translateAbort = controller;
    this.btnTranslatePt.disabled = true;
    this.translateProgressBox.hidden = false;
    this.translateProgressFill.style.width = '0%';
    this.translateStatusText.textContent = t('translatePreparing');

    let session: LocalTranslationSession | null = null;

    try {
      session = await createEnToPtTranslator((progress) => {
        if (progress.phase === 'downloading') {
          this.translateStatusText.textContent = t('translateDownloading', {
            pct: progress.percent
          });
          this.translateProgressFill.style.width = `${progress.percent}%`;
        } else {
          this.translateStatusText.textContent = t('translatePreparing');
        }
      }, controller.signal);

      const sourceRecord =
        (await getArchivedBook(sourceId)) ?? this.quickLocalRecord ?? this.sharedRecord;
      let pdfBytes: Uint8Array;
      let translatedTitle = baseTitle;

      if (sourceFormat === 'pdf') {
        const totalPages = this.pdfEngine.numPages;
        const coverImage = await this.pdfEngine.renderCoverJpeg(1, 720);
        const skipPage1Text =
          Boolean(coverImage) && totalPages > 1 && (await this.pdfEngine.isVisualPage(1));
        const startPage = skipPage1Text ? 2 : 1;

        const pagesRaw: ReflowBlock[][] = [];
        let totalBlocks = 0;

        for (let p = startPage; p <= totalPages; p++) {
          if (controller.signal.aborted) {
            throw new DOMException('Translation aborted', 'AbortError');
          }
          this.translateStatusText.textContent = t('translateExtracting', {
            done: p,
            total: totalPages
          });
          const data = await this.pdfEngine.extractPageFlowBlocks(p, true);
          if (data.blocks.length > 0) {
            pagesRaw.push(data.blocks);
            totalBlocks += data.blocks.length;
          }
        }

        if (totalBlocks === 0 && !coverImage) {
          this.showToast(t('translateEmptyToast'));
          return;
        }

        translatedTitle =
          (await translatePlainText(baseTitle, session, controller.signal)) || baseTitle;

        const translatedPages: ReflowBlock[][] = [];
        let doneSoFar = 0;

        for (const pageBlocks of pagesRaw) {
          const translatedPage = await translateReflowBlocks(
            pageBlocks,
            session,
            (progress) => {
              const globalDone = doneSoFar + (progress.done ?? 0);
              const pct = Math.min(100, Math.round((globalDone / Math.max(1, totalBlocks)) * 100));
              this.translateStatusText.textContent = t('translateRunning', {
                done: globalDone,
                total: totalBlocks,
                pct
              });
              this.translateProgressFill.style.width = `${pct}%`;
            },
            controller.signal
          );
          doneSoFar += pageBlocks.length;
          translatedPages.push(translatedPage);
        }

        this.translateStatusText.textContent = t('translateBuildingPdf');
        this.translateProgressFill.style.width = '100%';
        const { buildTranslatedPdfFromPages } = await import('./pdfBuilder');
        pdfBytes = buildTranslatedPdfFromPages(translatedTitle, translatedPages, coverImage);
      } else {
        const rawBlocks: ReflowBlock[] = [];
        if (sourceRecord) {
          this.translateStatusText.textContent = t('translateExtracting', { done: 1, total: 1 });
          const { extractWordDocument } = await import('./docEngines/wordEngine');
          const extracted = await extractWordDocument(sourceRecord.data);
          for (const block of extracted.blocks) {
            rawBlocks.push(block);
          }
        }

        if (rawBlocks.length === 0) {
          this.showToast(t('translateEmptyToast'));
          return;
        }

        translatedTitle =
          (await translatePlainText(baseTitle, session, controller.signal)) || baseTitle;

        const translatedBlocks = await translateReflowBlocks(
          rawBlocks,
          session,
          (progress) => {
            this.translateStatusText.textContent = t('translateRunning', {
              done: progress.done ?? 0,
              total: progress.total ?? rawBlocks.length,
              pct: progress.percent
            });
            this.translateProgressFill.style.width = `${progress.percent}%`;
          },
          controller.signal
        );

        this.translateStatusText.textContent = t('translateBuildingPdf');
        this.translateProgressFill.style.width = '100%';
        const { buildTranslatedPdf } = await import('./pdfBuilder');
        pdfBytes = buildTranslatedPdf(translatedTitle, translatedBlocks);
      }

      const pdfBuffer = pdfBytes.slice(0).buffer;
      const cleanTranslatedBase = translatedTitle.replace(/[\\/:*?"<>|]/g, '').trim() || baseTitle;
      const translatedFileName = `${cleanTranslatedBase} (PT-BR).pdf`;
      const translatedId = `${sourceId.replace(/__pt-br$/i, '')}__pt-br`;

      this.appearance.close();
      await this.archiveDocument(
        translatedId,
        translatedFileName,
        pdfBuffer.byteLength,
        'pdf',
        pdfBuffer,
        true,
        undefined,
        1,
        null,
        sourceRecord?.coverDataUrl ?? null
      );

      this.showToast(t('translateDoneToast', { name: cleanTranslatedBase }));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        this.showToast(t('translateCancelledToast'));
      } else {
        this.showToast(t('translateErrorToast'));
      }
    } finally {
      this.translateAbort = null;
      this.btnTranslatePt.disabled = false;
      this.translateProgressBox.hidden = true;
      this.translateProgressFill.style.width = '0%';
    }
  }

  private showToast(message: string): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, 2600);
  }

  private renderCurrentLibraryView(): void {
    this.updateVisibleTabs(this.cachedBooks);
    this.renderShelf(this.cachedBooks);
  }

  private async refreshLibrary(): Promise<void> {
    const seq = ++this.libraryRefreshSeq;
    let books: BookMeta[] = this.cachedBooks;
    try {
      books = await listArchivedBooks();
    } catch {
      // Fall back to cached books if IndexedDB fails unexpectedly
    }
    if (seq !== this.libraryRefreshSeq) return;
    this.cachedBooks = books;
    this.updateVisibleTabs(books);
    this.renderShelf(books);
  }

  private updateVisibleTabs(books: BookMeta[]): void {
    const counts: Record<DocFormat, number> = {
      pdf: 0,
      epub: 0,
      xml: 0,
      word: 0,
      excel: 0
    };
    for (const b of books) {
      const fmt = b.format ?? 'pdf';
      counts[fmt]++;
    }

    this.shelfToolbar.hidden = books.length === 0;
    this.shelfTabs.hidden = books.length === 0;

    if (this.activeFilter !== 'all' && this.activeFilter !== 'stats' && counts[this.activeFilter] === 0) {
      this.activeFilter = 'all';
    }

    this.shelfTabs.querySelectorAll<HTMLButtonElement>('.shelf-tab').forEach((btn) => {
      const filter = (btn.dataset.filter as ShelfFilter | 'stats') || 'all';
      if (filter !== 'all' && filter !== 'stats') {
        btn.hidden = counts[filter] === 0;
      } else {
        btn.hidden = false;
      }
      btn.classList.toggle('active', filter === this.activeFilter);
    });
  }

  private buildCoverVisual(book: BookMeta): HTMLElement {
    const format: DocFormat = book.format ?? 'pdf';
    if ((format === 'pdf' || format === 'epub') && book.coverDataUrl) {
      const img = document.createElement('img');
      img.src = book.coverDataUrl;
      img.alt = formatDisplayTitle(book.name);
      img.loading = 'lazy';
      return img;
    }

    const card = document.createElement('div');
    card.className = `doc-cover-card fmt-${format}`;

    const badge = document.createElement('span');
    badge.className = 'doc-cover-badge';
    if (format === 'xml') badge.textContent = book.isNfe ? 'NF-e' : 'XML';
    else if (format === 'epub') badge.textContent = 'EPUB';
    else if (format === 'word') badge.textContent = 'DOCX';
    else if (format === 'excel') badge.textContent = book.name.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLSX';
    else badge.textContent = 'PDF';

    const title = document.createElement('div');
    title.className = 'doc-cover-title';
    title.textContent = formatDisplayTitle(book.name);

    card.append(badge, title);

    if (format === 'excel') {
      const miniGrid = document.createElement('div');
      miniGrid.className = 'excel-mini-grid';
      miniGrid.innerHTML = '<span></span><span></span><span></span><span></span><span></span><span></span>';
      card.appendChild(miniGrid);
    } else if (book.excerpt) {
      const ex = document.createElement('div');
      ex.className = 'doc-cover-excerpt';
      ex.textContent = book.excerpt;
      card.appendChild(ex);
    }

    const sub = document.createElement('div');
    sub.className = 'doc-cover-sub';
    sub.textContent = book.subtitle || `${book.numPages} p.`;
    card.appendChild(sub);

    return card;
  }

  private getEffectiveBookFolder(
    bookId: string,
    foldersState: LibraryFoldersState
  ): string | null {
    const assigned = foldersState.assignments[bookId] ?? '';
    return assigned && foldersState.folders.includes(assigned) ? assigned : null;
  }

  private renderFolderBar(foldersState: LibraryFoldersState): void {
    this.folderBar.innerHTML = '';

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `folder-chip${this.activeFolder === 'all' ? ' active' : ''}`;
    allBtn.textContent = t('folderAll');
    allBtn.addEventListener('click', () => {
      this.activeFolder = 'all';
      this.renderCurrentLibraryView();
    });
    this.folderBar.appendChild(allBtn);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'folder-chip add-btn';
    addBtn.textContent = t('folderNewBtn');
    addBtn.addEventListener('click', () => {
      const raw = window.prompt(t('folderNewPrompt'), '');
      const clean = raw?.trim() ?? '';
      if (!clean) return;
      addLibraryFolder(clean);
      if (this.driveSync.isConnected()) {
        void this.driveSync.ensureSubfolder(clean);
      }
      this.scheduleMetadataSync();
      void this.refreshLibrary();
    });
    this.folderBar.appendChild(addBtn);

    if (this.cachedBooks.length > 0) {
      const uncategorizedCount = this.cachedBooks.filter(
        (b) => !this.getEffectiveBookFolder(b.id, foldersState)
      ).length;
      const aiBtn = document.createElement('button');
      aiBtn.type = 'button';
      aiBtn.className = 'folder-chip ai-organize-btn';
      aiBtn.textContent = this.aiOrganizingFolders
        ? t('folderAutoRunningBtn')
        : uncategorizedCount > 0
          ? `${t('folderAutoBtn')} (${uncategorizedCount})`
          : t('folderAutoBtn');
      aiBtn.title = t('folderAutoBtnTitle');
      aiBtn.disabled = this.aiOrganizingFolders;
      aiBtn.addEventListener('click', () => {
        void this.organizeUncategorizedBooksWithAi();
      });
      this.folderBar.appendChild(aiBtn);
    }

    for (const folder of foldersState.folders) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `folder-chip${this.activeFolder === folder ? ' active' : ''}`;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = folder;
      chip.appendChild(nameSpan);

      const del = document.createElement('span');
      del.className = 'folder-chip-del';
      del.textContent = '×';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window.confirm(t('folderDeleteConfirm', { folder }))) {
          deleteLibraryFolder(folder);
          if (this.activeFolder === folder) this.activeFolder = 'all';
          this.scheduleMetadataSync();
          void this.refreshLibrary();
        }
      });
      chip.appendChild(del);

      chip.addEventListener('click', () => {
        this.activeFolder = folder;
        this.renderCurrentLibraryView();
      });
      this.folderBar.appendChild(chip);
    }
  }

  private async autoCategorizeBookFolder(
    record: Pick<
      StoredBook,
      'id' | 'name' | 'format' | 'subtitle' | 'excerpt' | 'isNfe' | 'driveFileId'
    >,
    silentToast = false
  ): Promise<string | null> {
    if (this.getEffectiveBookFolder(record.id, loadLibraryFolders())) return null;
    const apiKey = await getSavedGeminiKey();
    if (!apiKey || !looksLikeGeminiKey(apiKey)) return null;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12_000);
    try {
      const folder = await suggestBookFolderWithGemini({
        apiKey,
        title: formatDisplayTitle(record.name),
        format: record.format ?? 'pdf',
        subtitle: record.subtitle,
        excerpt: record.excerpt,
        isNfe: record.isNfe,
        existingFolders: loadLibraryFolders().folders,
        locale: getLocale(),
        signal: controller.signal
      });
      if (!folder) return null;
      if (this.getEffectiveBookFolder(record.id, loadLibraryFolders())) return null;

      assignBookFolder(record.id, folder);

      if (this.driveSync.isConnected()) {
        void this.driveSync.ensureSubfolder(folder);
        const driveId = record.driveFileId || (await getArchivedBook(record.id))?.driveFileId;
        if (driveId) {
          void this.driveSync.moveFileToFolder(driveId, folder);
        }
        this.scheduleMetadataSync();
      }

      if (!silentToast) {
        this.showToast(t('folderAutoAssignedToast', { folder }));
      }
      if (this.libraryView && !this.libraryView.hidden) {
        void this.refreshLibrary();
      }
      return folder;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }

  private async organizeUncategorizedBooksWithAi(): Promise<void> {
    if (this.aiOrganizingFolders) return;
    const apiKey = await getSavedGeminiKey();
    if (!apiKey || !looksLikeGeminiKey(apiKey)) {
      this.showToast(t('folderAutoNeedKeyToast'));
      return;
    }

    const targets = this.cachedBooks.filter(
      (b) => !this.getEffectiveBookFolder(b.id, loadLibraryFolders())
    );
    if (targets.length === 0) {
      this.showToast(t('folderAutoAllOrganizedToast'));
      return;
    }

    this.aiOrganizingFolders = true;
    this.renderCurrentLibraryView();
    try {
      let movedCount = 0;
      for (const book of targets) {
        const assigned = await this.autoCategorizeBookFolder(book, true);
        if (assigned) movedCount++;
      }
      if (movedCount > 0) {
        this.showToast(t('folderAutoBatchDoneToast', { count: movedCount }));
      } else {
        this.showToast(t('folderAutoErrorToast'));
      }
    } finally {
      this.aiOrganizingFolders = false;
      await this.refreshLibrary();
    }
  }

  private openDictionaryModal(rawText = ''): void {
    const word = cleanDictWord(rawText);
    this.dictBackdrop.hidden = false;
    this.dictModal.hidden = false;
    this.inputDictWord.value = word;
    if (word) {
      void this.runDictionaryLookup(word);
    } else {
      this.dictResult.innerHTML = `<p class="dict-empty-hint">${t('dictEmptyHint')}</p>`;
      this.inputDictWord.focus();
    }
  }

  private closeDictionaryModal(): void {
    this.dictAbort?.abort();
    this.dictAbort = null;
    this.dictBackdrop.hidden = true;
    this.dictModal.hidden = true;
  }

  private async runDictionaryLookup(rawWord: string): Promise<void> {
    const word = cleanDictWord(rawWord);
    if (!word) {
      this.dictResult.innerHTML = `<p class="dict-empty-hint">${t('dictEmptyHint')}</p>`;
      return;
    }
    this.inputDictWord.value = word;
    this.dictAbort?.abort();
    const controller = new AbortController();
    this.dictAbort = controller;
    this.dictResult.innerHTML = `<p class="dict-empty-hint">${t('dictLoading')}</p>`;

    try {
      const lang = (this.selectDictLang.value as DictLang) || 'auto';
      const result = await lookupWord(word, lang, getLocale(), controller.signal);
      if (controller.signal.aborted) return;
      if (!result) {
        this.dictResult.innerHTML = '';
        const p = document.createElement('p');
        p.className = 'dict-empty-hint';
        p.textContent = t('dictNotFound', { word });
        this.dictResult.appendChild(p);
        return;
      }
      this.renderDictionaryResult(result);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      this.dictResult.innerHTML = '';
      const p = document.createElement('p');
      p.className = 'dict-empty-hint';
      p.textContent = t('dictNotFound', { word });
      this.dictResult.appendChild(p);
    }
  }

  private renderDictionaryResult(result: DictionaryResult): void {
    this.dictResult.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'dict-head';

    const titleWrap = document.createElement('div');
    const wordEl = document.createElement('strong');
    wordEl.className = 'dict-word';
    wordEl.textContent = result.word;
    titleWrap.appendChild(wordEl);

    if (result.phonetic) {
      const ph = document.createElement('span');
      ph.className = 'dict-phonetic';
      ph.textContent = result.phonetic;
      titleWrap.appendChild(ph);
    }

    const badges = document.createElement('div');
    badges.className = 'dict-badges';
    const langBadge = document.createElement('span');
    langBadge.className = 'dict-badge';
    langBadge.textContent = result.languageName;
    badges.appendChild(langBadge);
    if (result.cached) {
      const cacheBadge = document.createElement('span');
      cacheBadge.className = 'dict-badge is-offline';
      cacheBadge.textContent = t('dictCachedBadge');
      badges.appendChild(cacheBadge);
    }
    if (result.audioUrl) {
      const audioBtn = document.createElement('button');
      audioBtn.type = 'button';
      audioBtn.className = 'dict-audio-btn';
      audioBtn.textContent = '🔊';
      audioBtn.title = t('dictListenBtn');
      audioBtn.setAttribute('aria-label', t('dictListenBtn'));
      audioBtn.addEventListener('click', () => {
        const audio = new Audio(result.audioUrl);
        void audio.play().catch(() => undefined);
      });
      badges.appendChild(audioBtn);
    }

    head.append(titleWrap, badges);
    this.dictResult.appendChild(head);

    for (const group of result.groups) {
      const section = document.createElement('div');
      section.className = 'dict-group';
      if (group.partOfSpeech) {
        const pos = document.createElement('span');
        pos.className = 'dict-pos';
        pos.textContent = group.partOfSpeech;
        section.appendChild(pos);
      }
      const list = document.createElement('ol');
      list.className = 'dict-senses';
      for (const sense of group.senses) {
        const li = document.createElement('li');
        const def = document.createElement('p');
        def.textContent = sense.definition;
        li.appendChild(def);
        for (const ex of sense.examples) {
          const exEl = document.createElement('em');
          exEl.className = 'dict-example';
          exEl.textContent = `"${ex}"`;
          li.appendChild(exEl);
        }
        if (sense.synonyms.length > 0) {
          const synRow = document.createElement('div');
          synRow.className = 'dict-syns';
          const lbl = document.createElement('span');
          lbl.textContent = `${t('dictSynonyms')}: `;
          synRow.appendChild(lbl);
          for (const syn of sense.synonyms) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'dict-syn-chip';
            chip.textContent = syn;
            chip.addEventListener('click', () => {
              void this.runDictionaryLookup(syn);
            });
            synRow.appendChild(chip);
          }
          li.appendChild(synRow);
        }
        list.appendChild(li);
      }
      section.appendChild(list);
      this.dictResult.appendChild(section);
    }
  }

  private renderStatsView(books: BookMeta[]): void {
    const summary = getReadingSummary(books, (id) => loadBookProgress(id), getLocale());
    this.statsView.innerHTML = '';

    const kpiGrid = document.createElement('div');
    kpiGrid.className = 'stats-kpi-grid';
    const formatTime = (mins: number) =>
      mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;

    const kpis = [
      { label: t('statsFinished'), value: String(summary.finishedCount) },
      { label: t('statsInProgress'), value: String(summary.inProgressCount) },
      { label: t('statsUnread'), value: String(summary.unreadCount) },
      { label: t('statsTotalTime'), value: formatTime(summary.totalMinutes) }
    ];
    for (const item of kpis) {
      const card = document.createElement('div');
      card.className = 'stats-kpi-card';
      const val = document.createElement('strong');
      val.textContent = item.value;
      const lbl = document.createElement('span');
      lbl.textContent = item.label;
      card.append(val, lbl);
      kpiGrid.appendChild(card);
    }
    this.statsView.appendChild(kpiGrid);

    const pills = document.createElement('div');
    pills.className = 'stats-sub-pills';
    const subItems = [
      `${t('statsAvgDaily')}: ${formatTime(summary.avgDailyMinutes7d)}`,
      `${t('statsStreak')}: ${summary.streakDays} ${t('statsDaysUnit')}`,
      `${t('statsHighlights')}: ${summary.totalHighlights}`
    ];
    for (const text of subItems) {
      const pill = document.createElement('span');
      pill.className = 'stats-sub-pill';
      pill.textContent = text;
      pills.appendChild(pill);
    }
    this.statsView.appendChild(pills);

    const chartCard = document.createElement('div');
    chartCard.className = 'stats-section-card';
    const chartTitle = document.createElement('h4');
    chartTitle.textContent = t('statsLast7Title');
    chartCard.appendChild(chartTitle);

    const chart = document.createElement('div');
    chart.className = 'stats-chart';
    const maxMin = Math.max(10, ...summary.last7Days.map((d) => d.minutes));
    for (const day of summary.last7Days) {
      const col = document.createElement('div');
      col.className = 'stats-bar-col';
      const val = document.createElement('span');
      val.className = 'stats-bar-val';
      val.textContent = day.minutes > 0 ? `${day.minutes}m` : '';
      const track = document.createElement('div');
      track.className = 'stats-bar-track';
      const fill = document.createElement('div');
      fill.className = 'stats-bar-fill';
      fill.style.height = `${Math.max(day.minutes > 0 ? 8 : 2, Math.round((day.minutes / maxMin) * 100))}%`;
      track.appendChild(fill);
      const lbl = document.createElement('span');
      lbl.className = 'stats-bar-label';
      lbl.textContent = day.label;
      col.append(val, track, lbl);
      chart.appendChild(col);
    }
    chartCard.appendChild(chart);
    this.statsView.appendChild(chartCard);

    const listCard = document.createElement('div');
    listCard.className = 'stats-section-card';
    const listTitle = document.createElement('h4');
    listTitle.textContent = t('statsInProgressTitle');
    listCard.appendChild(listTitle);

    if (summary.inProgressBooks.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'stats-empty-note';
      empty.textContent = t('statsEmptyInProgress');
      listCard.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'stats-progress-list';
      for (const b of summary.inProgressBooks) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'stats-book-row';
        const top = document.createElement('div');
        top.className = 'stats-book-top';
        const name = document.createElement('strong');
        name.textContent = formatDisplayTitle(b.name);
        const pct = document.createElement('span');
        pct.textContent = `${b.pct}%`;
        top.append(name, pct);

        const bar = document.createElement('div');
        bar.className = 'book-progress-bar';
        const fill = document.createElement('div');
        fill.className = 'book-progress-fill';
        fill.style.width = `${b.pct}%`;
        bar.appendChild(fill);

        const meta = document.createElement('span');
        meta.className = 'stats-book-meta';
        meta.textContent = t('statsPageOf', { page: b.currentPage, total: b.numPages });

        row.append(top, bar, meta);
        row.addEventListener('click', () => {
          void this.openArchivedById(b.id);
        });
        list.appendChild(row);
      }
      listCard.appendChild(list);
    }
    this.statsView.appendChild(listCard);
  }

  private renderShelf(books: BookMeta[]): void {
    if (this.activeFilter === 'stats') {
      this.shelfGrid.hidden = true;
      this.shelfEmpty.hidden = true;
      this.folderBar.hidden = true;
      this.libSearchWrap.hidden = true;
      this.shelfCount.hidden = true;
      this.statsView.hidden = false;
      this.renderStatsView(books);
      return;
    }

    this.statsView.hidden = true;
    this.shelfGrid.hidden = false;
    this.libSearchWrap.hidden = false;
    this.shelfGrid.innerHTML = '';
    const foldersState = loadLibraryFolders();
    if (this.activeFolder !== 'all' && !foldersState.folders.includes(this.activeFolder)) {
      this.activeFolder = 'all';
    }
    this.folderBar.hidden = books.length === 0 && foldersState.folders.length === 0;
    this.renderFolderBar(foldersState);

    const q = this.libraryQuery.trim().toLowerCase();
    const filtered = books.filter((b) => {
      const fmt: DocFormat = b.format ?? 'pdf';
      if (this.activeFilter !== 'all' && fmt !== this.activeFilter) return false;
      if (this.activeFolder !== 'all' && foldersState.assignments[b.id] !== this.activeFolder) {
        return false;
      }
      if (q) {
        const folderLabel = foldersState.assignments[b.id] ?? '';
        const hay = `${b.name} ${formatDisplayTitle(b.name)} ${b.subtitle ?? ''} ${b.excerpt ?? ''} ${folderLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (books.length === 0) {
      this.shelfCount.hidden = false;
      this.shelfCount.textContent = t('librarySubtitleEmpty');
    } else {
      this.shelfCount.hidden = true;
    }

    this.shelfEmpty.hidden = filtered.length > 0;
    this.shelfGrid.hidden = filtered.length === 0;
    if (filtered.length === 0) {
      if (q) {
        this.shelfEmptyTitle.textContent = t('shelfEmptySearch', { query: this.libraryQuery.trim() });
        this.shelfEmptyDesc.hidden = true;
        this.shelfEmptyActions.hidden = true;
      } else if (books.length > 0) {
        this.shelfEmptyTitle.textContent = t('shelfEmptyTab');
        this.shelfEmptyDesc.hidden = true;
        this.shelfEmptyActions.hidden = true;
      } else {
        this.shelfEmptyTitle.textContent = t('shelfEmptyTitle');
        this.shelfEmptyDesc.hidden = false;
        this.shelfEmptyDesc.textContent = t('shelfEmptyDesc');
        this.shelfEmptyActions.hidden = false;
      }
    }

    for (const book of filtered) {
      const fmt: DocFormat = book.format ?? 'pdf';
      const progress = loadBookProgress(book.id);
      const currentPage =
        book.markedPage ?? progress.markedPage ?? book.lastPage ?? progress.lastPage ?? 1;
      const pct =
        book.numPages > 0 ? Math.min(100, Math.round((currentPage / book.numPages) * 100)) : 0;
      const isMarked = Boolean(book.markedPage ?? progress.markedPage);
      const isPaged = fmt === 'pdf' || fmt === 'word' || fmt === 'epub';
      const hasProgress = isPaged && (currentPage > 1 || isMarked);

      const card = document.createElement('div');
      card.className = 'book-card';
      card.setAttribute('role', 'button');
      card.tabIndex = 0;

      const coverBox = document.createElement('div');
      coverBox.className = 'book-cover-box';
      coverBox.appendChild(this.buildCoverVisual(book));

      if ((fmt === 'pdf' || fmt === 'epub') && book.coverDataUrl) {
        const fmtPill = document.createElement('span');
        fmtPill.className = 'cover-fmt-pill';
        fmtPill.textContent = fmt.toUpperCase();
        coverBox.appendChild(fmtPill);
      }

      if (book.driveFileId) {
        const cloudTag = document.createElement('span');
        cloudTag.className = 'book-drive-tag';
        cloudTag.title = t('driveSyncedBadge');
        cloudTag.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 18.5h9.8a4.2 4.2 0 0 0 .7-8.35A5.5 5.5 0 0 0 7.4 8.5 4.5 4.5 0 0 0 7.5 18.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
        coverBox.appendChild(cloudTag);
      }

      if (isMarked && isPaged) {
        const tag = document.createElement('span');
        tag.className = 'book-marked-tag';
        tag.textContent = t('markedPill');
        coverBox.appendChild(tag);
      }

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'book-delete-btn';
      deleteBtn.title = t('removeBookTitle');
      deleteBtn.setAttribute('aria-label', t('removeBookTitle'));
      deleteBtn.textContent = '×';
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willSyncDrive =
          this.driveSync.isConnected() || this.driveSync.shouldAutoReconnect();
        const confirmMsg = willSyncDrive
          ? t('removeBookConfirmDrive', { name: formatDisplayTitle(book.name) })
          : t('removeBookConfirm', { name: formatDisplayTitle(book.name) });
        if (!window.confirm(confirmMsg)) return;

        // Record tombstone immediately so no in-flight or future sync brings it back
        if (willSyncDrive || book.driveFileId) {
          this.driveSync.queueBookDelete({
            folioId: book.id,
            driveFileId: book.driveFileId,
            name: book.name
          });
        }

        void (async () => {
          await deleteArchivedBook(book.id);
          assignBookFolder(book.id, null);
          if (getLastActiveBookId() === book.id) {
            setLastActiveBookId(null);
          }
          await this.refreshLibrary();

          if (willSyncDrive || book.driveFileId) {
            const deletedOnDrive = await this.driveSync.deleteBookFromDrive({
              folioId: book.id,
              driveFileId: book.driveFileId,
              name: book.name
            });
            this.showToast(
              deletedOnDrive
                ? t('bookRemovedDriveToast', { name: formatDisplayTitle(book.name) })
                : t('bookRemovedToast', { name: formatDisplayTitle(book.name) })
            );
          } else {
            this.showToast(t('bookRemovedToast', { name: formatDisplayTitle(book.name) }));
          }
        })();
      });
      coverBox.appendChild(deleteBtn);

      const body = document.createElement('div');
      body.className = 'book-card-body';

      const title = document.createElement('div');
      title.className = 'book-card-title';
      title.textContent = formatDisplayTitle(book.name);

      const progBar = document.createElement('div');
      progBar.className = 'book-progress-bar';
      const progFill = document.createElement('div');
      progFill.className = 'book-progress-fill';
      progFill.style.width = isPaged ? `${pct}%` : '100%';
      progBar.appendChild(progFill);

      const meta = document.createElement('div');
      meta.className = 'book-card-meta';
      const leftSpan = document.createElement('span');
      if (isPaged) {
        leftSpan.textContent = hasProgress
          ? t('cardStoppedAt', { page: currentPage, total: book.numPages })
          : t('pageProgressPill', { page: currentPage, total: book.numPages });
      } else {
        leftSpan.textContent = book.subtitle || fmt.toUpperCase();
      }
      const rightSpan = document.createElement('span');
      rightSpan.textContent = formatBytes(book.size);
      meta.append(leftSpan, rightSpan);

      const openHandler = () => void this.openArchivedById(book.id);

      const ctaBtn = document.createElement('button');
      ctaBtn.type = 'button';
      ctaBtn.className = `book-card-cta${hasProgress ? ' is-resume' : ''}`;
      if (hasProgress) {
        ctaBtn.textContent = t('cardContinuePageBtn', { page: currentPage });
      } else if (isPaged) {
        ctaBtn.textContent = t('cardReadBtn');
      } else {
        ctaBtn.textContent = t('cardOpenBtn');
      }
      ctaBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openHandler();
      });

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'book-card-share-btn';
      shareBtn.title = t('shareBookTitle');
      shareBtn.setAttribute('aria-label', t('shareBookTitle'));
      shareBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="6" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="19" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
      shareBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        void this.shareBookById(book.id);
      });

      const currentFolder = foldersState.assignments[book.id] ?? '';
      const folderSelect = document.createElement('select');
      folderSelect.className = 'book-folder-select';
      folderSelect.title = t('folderAssignTitle');
      folderSelect.setAttribute('aria-label', t('folderAssignTitle'));

      const noneOpt = document.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = `📁 ${t('folderNoneOption')}`;
      folderSelect.appendChild(noneOpt);

      for (const fName of foldersState.folders) {
        const opt = document.createElement('option');
        opt.value = fName;
        opt.textContent = `📁 ${fName}`;
        folderSelect.appendChild(opt);
      }

      const newOpt = document.createElement('option');
      newOpt.value = '__new__';
      newOpt.textContent = `+ ${t('folderNewBtn').replace(/^\+\s*/, '')}...`;
      folderSelect.appendChild(newOpt);

      folderSelect.value =
        currentFolder && foldersState.folders.includes(currentFolder) ? currentFolder : '';

      const stopBubble = (e: Event) => e.stopPropagation();
      folderSelect.addEventListener('click', stopBubble);
      folderSelect.addEventListener('keydown', stopBubble);
      folderSelect.addEventListener('change', (e) => {
        e.stopPropagation();
        const picked = folderSelect.value;
        if (picked === '__new__') {
          const raw = window.prompt(t('folderNewPrompt'), '');
          const clean = raw?.trim() ?? '';
          if (!clean) {
            folderSelect.value =
              currentFolder && foldersState.folders.includes(currentFolder) ? currentFolder : '';
            return;
          }
          addLibraryFolder(clean);
          assignBookFolder(book.id, clean);
          if (this.driveSync.isConnected()) {
            void this.driveSync.ensureSubfolder(clean);
            if (book.driveFileId) {
              void this.driveSync.moveFileToFolder(book.driveFileId, clean);
            }
          }
          this.scheduleMetadataSync();
          this.showToast(t('folderMovedToast', { folder: clean }));
          void this.refreshLibrary();
          return;
        }

        const nextFolder = picked || null;
        assignBookFolder(book.id, nextFolder);
        if (book.driveFileId && this.driveSync.isConnected()) {
          void this.driveSync.moveFileToFolder(book.driveFileId, nextFolder);
        }
        this.scheduleMetadataSync();
        this.showToast(
          nextFolder
            ? t('folderMovedToast', { folder: nextFolder })
            : t('folderRemovedToast')
        );
        void this.refreshLibrary();
      });

      const actionsRow = document.createElement('div');
      actionsRow.className = 'book-card-actions';
      actionsRow.append(ctaBtn, shareBtn);

      body.append(title, folderSelect, progBar, meta, actionsRow);
      card.append(coverBox, body);

      card.addEventListener('click', openHandler);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openHandler();
        }
      });

      this.shelfGrid.appendChild(card);
    }
  }

  private canAutoReloadForUpdate(): boolean {
    const key = 'folio.autoReloadAt.v1';
    const cooldownMs = 15_000;
    try {
      const now = Date.now();
      const last = Number(sessionStorage.getItem(key) || '0');
      if (Number.isFinite(last) && last > 0 && now - last < cooldownMs) {
        return false;
      }
      sessionStorage.setItem(key, String(now));
      return true;
    } catch {
      return true;
    }
  }

  private registerServiceWorker(): void {
    window.addEventListener('vite:preloadError', (event) => {
      event.preventDefault();
      if (!this.isNativeAndroidReader && this.canAutoReloadForUpdate()) {
        window.location.reload();
      }
    });

    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (
          hadController &&
          !reloading &&
          !this.isNativeAndroidReader &&
          this.canAutoReloadForUpdate()
        ) {
          reloading = true;
          window.location.reload();
        }
      });

      window.addEventListener('load', () => {
        void navigator.serviceWorker
          .register('./sw.js', { updateViaCache: 'none' })
          .then((reg) => {
            void reg.update().catch(() => undefined);
          })
          .catch(() => undefined);
      });
    }
  }
}

new FolioApp();
