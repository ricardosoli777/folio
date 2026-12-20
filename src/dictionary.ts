export type DictLang = 'auto' | 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it';

export interface DictionarySense {
  definition: string;
  examples: string[];
  synonyms: string[];
}

export interface DictionaryEntryGroup {
  partOfSpeech: string;
  senses: DictionarySense[];
}

export interface DictionaryResult {
  word: string;
  languageName: string;
  languageCode: string;
  phonetic?: string;
  audioUrl?: string;
  groups: DictionaryEntryGroup[];
  cached?: boolean;
}

const DICT_CACHE_KEY = 'folio.dict.cache.v1';
const MAX_CACHE_ENTRIES = 200;

export function cleanDictWord(raw: string): string {
  return raw
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .split(/\s+/)[0]
    ?.toLowerCase() ?? '';
}

function loadCache(): Record<string, DictionaryResult> {
  try {
    const raw = localStorage.getItem(DICT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, DictionaryResult>) : {};
  } catch {
    return {};
  }
}

function saveCache(key: string, result: DictionaryResult): void {
  try {
    const cache = loadCache();
    cache[key] = result;
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE_ENTRIES) {
      for (const oldKey of keys.slice(0, keys.length - MAX_CACHE_ENTRIES)) {
        delete cache[oldKey];
      }
    }
    localStorage.setItem(DICT_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

interface FreeDictApiResponse {
  word?: string;
  entries?: Array<{
    language?: { code?: string; name?: string };
    partOfSpeech?: string;
    pronunciations?: Array<{ text?: string }>;
    senses?: Array<{
      definition?: string;
      examples?: string[];
      synonyms?: string[];
    }>;
  }>;
}

interface DictDevResponseItem {
  word?: string;
  phonetic?: string;
  phonetics?: Array<{ text?: string; audio?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    definitions?: Array<{
      definition?: string;
      example?: string;
      synonyms?: string[];
    }>;
    synonyms?: string[];
  }>;
}

async function queryFreeDictionaryApi(
  code: string,
  word: string,
  signal?: AbortSignal
): Promise<DictionaryResult | null> {
  const res = await fetch(
    `https://freedictionaryapi.com/api/v1/entries/${encodeURIComponent(code)}/${encodeURIComponent(word)}`,
    { signal }
  );
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as FreeDictApiResponse | null;
  if (!data?.entries?.length) return null;

  const first = data.entries[0];
  const phonetic = first.pronunciations?.find((p) => p.text)?.text;
  const groups: DictionaryEntryGroup[] = [];

  for (const entry of data.entries.slice(0, 5)) {
    const senses: DictionarySense[] = [];
    for (const s of (entry.senses ?? []).slice(0, 5)) {
      const def = s.definition?.trim();
      if (!def) continue;
      senses.push({
        definition: def,
        examples: (s.examples ?? []).filter(Boolean).slice(0, 2),
        synonyms: (s.synonyms ?? []).filter(Boolean).slice(0, 6)
      });
    }
    if (senses.length > 0) {
      groups.push({
        partOfSpeech: entry.partOfSpeech || '',
        senses
      });
    }
  }

  if (groups.length === 0) return null;
  return {
    word: data.word || word,
    languageName: first.language?.name || code.toUpperCase(),
    languageCode: first.language?.code || code,
    phonetic,
    groups
  };
}

async function queryDictionaryApiDev(
  word: string,
  signal?: AbortSignal
): Promise<DictionaryResult | null> {
  const res = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    { signal }
  );
  if (!res.ok) return null;
  const arr = (await res.json().catch(() => null)) as DictDevResponseItem[] | null;
  if (!Array.isArray(arr) || arr.length === 0) return null;

  const item = arr[0];
  const phonetic = item.phonetic || item.phonetics?.find((p) => p.text)?.text;
  const rawAudio = item.phonetics?.find((p) => p.audio)?.audio;
  const audioUrl = rawAudio ? rawAudio.replace(/^\/\//, 'https://') : undefined;
  const groups: DictionaryEntryGroup[] = [];

  for (const m of (item.meanings ?? []).slice(0, 5)) {
    const senses: DictionarySense[] = [];
    const fallbackSyns = (m.synonyms ?? []).slice(0, 6);
    for (const d of (m.definitions ?? []).slice(0, 4)) {
      if (!d.definition?.trim()) continue;
      senses.push({
        definition: d.definition.trim(),
        examples: d.example ? [d.example] : [],
        synonyms: ((d.synonyms?.length ? d.synonyms : fallbackSyns) ?? []).slice(0, 6)
      });
    }
    if (senses.length > 0) {
      groups.push({
        partOfSpeech: m.partOfSpeech || '',
        senses
      });
    }
  }

  if (groups.length === 0) return null;
  return {
    word: item.word || word,
    languageName: 'English',
    languageCode: 'en',
    phonetic,
    audioUrl,
    groups
  };
}

export async function lookupWord(
  rawWord: string,
  lang: DictLang,
  uiLocale: 'pt-BR' | 'en',
  signal?: AbortSignal
): Promise<DictionaryResult | null> {
  const word = cleanDictWord(rawWord);
  if (!word) return null;

  const cacheKey = `${lang}:${word}`;
  const cache = loadCache();
  if (cache[cacheKey]) {
    return { ...cache[cacheKey], cached: true };
  }

  const order: string[] =
    lang === 'auto'
      ? uiLocale === 'en'
        ? ['en', 'pt', 'es']
        : ['pt', 'en', 'es']
      : [lang];

  for (const code of order) {
    try {
      const result = await queryFreeDictionaryApi(code, word, signal);
      if (result) {
        if (code === 'en') {
          try {
            const extra = await queryDictionaryApiDev(word, signal);
            if (extra?.audioUrl) result.audioUrl = extra.audioUrl;
            if (!result.phonetic && extra?.phonetic) result.phonetic = extra.phonetic;
          } catch {
            // optional enrichment only
          }
        }
        saveCache(cacheKey, result);
        return result;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
    }

    if (code === 'en') {
      try {
        const fallback = await queryDictionaryApiDev(word, signal);
        if (fallback) {
          saveCache(cacheKey, fallback);
          return fallback;
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
      }
    }
  }

  return null;
}
