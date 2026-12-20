import type { BookMeta, BookProgress } from './types';

const STATS_STORAGE_KEY = 'folio.reading.stats.v1';
const MAX_DAYS_RETAINED = 365;

export interface DailyReadingStats {
  seconds: number;
  pages: number;
}

interface PersistedReadingStats {
  days: Record<string, DailyReadingStats>;
  totalSeconds: number;
  totalPages: number;
}

export interface DayChartPoint {
  dateKey: string;
  label: string;
  minutes: number;
}

export interface InProgressBookStat {
  id: string;
  name: string;
  currentPage: number;
  numPages: number;
  pct: number;
  lastOpened: number;
}

export interface ReadingSummary {
  totalBooks: number;
  finishedCount: number;
  inProgressCount: number;
  unreadCount: number;
  totalHighlights: number;
  totalMinutes: number;
  totalPagesTurned: number;
  avgDailyMinutes7d: number;
  streakDays: number;
  last7Days: DayChartPoint[];
  inProgressBooks: InProgressBookStat[];
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadRawStats(): PersistedReadingStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { days: {}, totalSeconds: 0, totalPages: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistedReadingStats>;
    return {
      days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
      totalSeconds: typeof parsed.totalSeconds === 'number' ? parsed.totalSeconds : 0,
      totalPages: typeof parsed.totalPages === 'number' ? parsed.totalPages : 0
    };
  } catch {
    return { days: {}, totalSeconds: 0, totalPages: 0 };
  }
}

function saveRawStats(stats: PersistedReadingStats): void {
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - MAX_DAYS_RETAINED);
    const cutoffKey = toLocalDateKey(cutoff);
    for (const key of Object.keys(stats.days)) {
      if (key < cutoffKey) {
        delete stats.days[key];
      }
    }
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function recordReadingSeconds(seconds: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  const stats = loadRawStats();
  const key = toLocalDateKey(new Date());
  const bucket = stats.days[key] ?? { seconds: 0, pages: 0 };
  bucket.seconds += seconds;
  stats.days[key] = bucket;
  stats.totalSeconds += seconds;
  saveRawStats(stats);
}

export function recordPageTurn(): void {
  const stats = loadRawStats();
  const key = toLocalDateKey(new Date());
  const bucket = stats.days[key] ?? { seconds: 0, pages: 0 };
  bucket.pages += 1;
  stats.days[key] = bucket;
  stats.totalPages += 1;
  saveRawStats(stats);
}

export function getReadingSummary(
  books: BookMeta[],
  getProgress: (id: string) => BookProgress,
  locale: 'pt-BR' | 'en'
): ReadingSummary {
  const stats = loadRawStats();
  let finishedCount = 0;
  let inProgressCount = 0;
  let unreadCount = 0;
  let totalHighlights = 0;
  const inProgressBooks: InProgressBookStat[] = [];

  for (const book of books) {
    const prog = getProgress(book.id);
    totalHighlights += (prog.highlights ?? []).length;

    const fmt = book.format ?? 'pdf';
    if (fmt === 'xml' || fmt === 'excel') continue;

    const total = Math.max(0, book.numPages || 0);
    const currentPage = Math.max(
      1,
      book.markedPage ?? prog.markedPage ?? book.lastPage ?? prog.lastPage ?? 1
    );
    const pct = total > 0 ? Math.min(100, Math.round((currentPage / total) * 100)) : 0;
    const isMarked = Boolean(book.markedPage ?? prog.markedPage);

    const isFinished = total > 0 && (pct >= 98 || (total > 1 && currentPage >= total));
    const isInProgress = !isFinished && (currentPage > 1 || isMarked);

    if (isFinished) {
      finishedCount++;
    } else if (isInProgress) {
      inProgressCount++;
      inProgressBooks.push({
        id: book.id,
        name: book.name,
        currentPage,
        numPages: total,
        pct,
        lastOpened: book.lastOpened || 0
      });
    } else {
      unreadCount++;
    }
  }

  inProgressBooks.sort((a, b) => b.lastOpened - a.lastOpened);

  const dayFormatter = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'pt-BR', {
    weekday: 'short'
  });

  const last7Days: DayChartPoint[] = [];
  let seconds7d = 0;
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toLocalDateKey(d);
    const sec = stats.days[key]?.seconds ?? 0;
    seconds7d += sec;
    last7Days.push({
      dateKey: key,
      label: dayFormatter.format(d).replace('.', ''),
      minutes: Math.round(sec / 60)
    });
  }

  const isActiveDay = (d: Date): boolean => {
    const bucket = stats.days[toLocalDateKey(d)];
    return Boolean(bucket && (bucket.seconds >= 60 || bucket.pages >= 1));
  };

  let streakDays = 0;
  const cursor = new Date(today);
  if (!isActiveDay(cursor)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (isActiveDay(cursor) && streakDays < 365) {
    streakDays++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    totalBooks: finishedCount + inProgressCount + unreadCount,
    finishedCount,
    inProgressCount,
    unreadCount,
    totalHighlights,
    totalMinutes: Math.round(stats.totalSeconds / 60),
    totalPagesTurned: stats.totalPages,
    avgDailyMinutes7d: Math.round(seconds7d / 60 / 7),
    streakDays,
    last7Days,
    inProgressBooks: inProgressBooks.slice(0, 6)
  };
}
