import { geminiChat, getSavedGeminiKey } from './geminiApi';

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

const DICT_CACHE_KEY = 'folio.dict.cache.v2';
const MAX_CACHE_ENTRIES = 200;

export function cleanDictWord(raw: string): string {
  const firstToken =
    raw
      .trim()
      .split(/\s+/)
      .find((part) => /[\p{L}\p{N}]/u.test(part)) ?? '';
  return firstToken
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .toLowerCase();
}

function buildWordCandidates(word: string): string[] {
  const candidates = [word];
  if (word.length > 4) {
    if (word.endsWith('ões') || word.endsWith('ães')) {
      candidates.push(`${word.slice(0, -3)}ão`);
    } else if (word.endsWith('is') && word.length > 5) {
      candidates.push(`${word.slice(0, -2)}l`);
    } else if (word.endsWith('es') && word.length > 5) {
      candidates.push(word.slice(0, -2));
      candidates.push(word.slice(0, -1));
    } else if (word.endsWith('s')) {
      candidates.push(word.slice(0, -1));
    }
  }
  return Array.from(new Set(candidates.filter((w) => w.length >= 2)));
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

function expandPtGramGrp(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!clean) return '';
  if (clean === 'm.' || clean === 's. m.') return 'substantivo masc.';
  if (clean === 'f.' || clean === 's. f.') return 'substantivo fem.';
  if (clean.startsWith('adj')) return 'adjetivo';
  if (clean.startsWith('v.')) return 'verbo';
  if (clean === 'v') return 'verbo';
  if (clean.startsWith('adv')) return 'advérbio';
  if (clean.startsWith('prep')) return 'preposição';
  if (clean.startsWith('conj')) return 'conjunção';
  if (clean.startsWith('pron')) return 'pronome';
  if (clean.startsWith('interj')) return 'interjeição';
  return clean;
}

function cleanDicionarioAbertoLine(line: string): string {
  return line
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

interface DicionarioAbertoEntry {
  word?: string;
  xml?: string;
}

async function queryDicionarioAberto(
  word: string,
  signal?: AbortSignal
): Promise<DictionaryResult | null> {
  const res = await fetch(
    `https://api.dicionario-aberto.net/word/${encodeURIComponent(word)}`,
    { signal }
  );
  if (!res.ok) return null;
  const arr = (await res.json().catch(() => null)) as DicionarioAbertoEntry[] | null;
  if (!Array.isArray(arr) || arr.length === 0) return null;

  const grouped = new Map<string, DictionarySense[]>();

  for (const item of arr.slice(0, 3)) {
    const xml = item.xml?.trim();
    if (!xml) continue;

    let sensesNodes: Array<{ gram: string; defText: string }> = [];
    if (typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      const senseEls = Array.from(doc.getElementsByTagName('sense'));
      for (const el of senseEls) {
        const gram = el.getElementsByTagName('gramGrp')[0]?.textContent ?? '';
        const defText = el.getElementsByTagName('def')[0]?.textContent ?? '';
        if (defText.trim()) sensesNodes.push({ gram, defText });
      }
    }

    if (sensesNodes.length === 0) {
      const regex = /<sense[^>]*>([\s\S]*?)<\/sense>/gi;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(xml)) !== null) {
        const block = match[1];
        const gram = /<gramGrp[^>]*>([\s\S]*?)<\/gramGrp>/i.exec(block)?.[1] ?? '';
        const defText = /<def[^>]*>([\s\S]*?)<\/def>/i.exec(block)?.[1] ?? '';
        const cleanDef = defText.replace(/<[^>]+>/g, ' ').trim();
        if (cleanDef) sensesNodes.push({ gram: gram.replace(/<[^>]+>/g, ' '), defText: cleanDef });
      }
    }

    for (const node of sensesNodes) {
      const pos = expandPtGramGrp(node.gram) || 'definição';
      const bucket = grouped.get(pos) ?? [];
      const lines = node.defText
        .split(/\r?\n/)
        .map(cleanDicionarioAbertoLine)
        .filter((l) => l.length >= 2);
      for (const line of lines) {
        if (bucket.length >= 5) break;
        bucket.push({ definition: line, examples: [], synonyms: [] });
      }
      if (bucket.length > 0) grouped.set(pos, bucket);
    }
  }

  const groups: DictionaryEntryGroup[] = Array.from(grouped.entries()).map(
    ([partOfSpeech, senses]) => ({ partOfSpeech, senses })
  );
  if (groups.length === 0) return null;

  return {
    word: arr[0]?.word || word,
    languageName: 'Português',
    languageCode: 'pt',
    groups
  };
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

async function queryGeminiDictionaryFallback(
  word: string,
  uiLocale: 'pt-BR' | 'en',
  signal?: AbortSignal
): Promise<DictionaryResult | null> {
  const apiKey = await getSavedGeminiKey();
  if (!apiKey) return null;

  const isEn = uiLocale === 'en';
  const sys = isEn
    ? 'You are a concise multilingual dictionary. Reply ONLY with raw valid JSON (no markdown fences) in this exact format: {"partOfSpeech":"...","definition":"...","example":"...","synonyms":["..."],"lang":"..."}.'
    : 'Você é um dicionário multilíngue conciso. Responda SOMENTE em JSON puro válido (sem crases de markdown) exatamente neste formato: {"partOfSpeech":"...","definition":"...","example":"...","synonyms":["..."],"lang":"..."}. Responda a definição em português brasileiro.';

  const res = await geminiChat({
    apiKey,
    systemInstruction: sys,
    userMessage: word,
    signal
  });
  const raw = res.text.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(raw) as {
    partOfSpeech?: string;
    definition?: string;
    example?: string;
    synonyms?: string[];
    lang?: string;
  };
  if (!parsed?.definition?.trim()) return null;

  return {
    word,
    languageName: parsed.lang?.trim() || (isEn ? 'Gemini AI' : 'Gemini IA'),
    languageCode: uiLocale === 'en' ? 'en' : 'pt',
    groups: [
      {
        partOfSpeech: parsed.partOfSpeech?.trim() || '',
        senses: [
          {
            definition: parsed.definition.trim(),
            examples: parsed.example?.trim() ? [parsed.example.trim()] : [],
            synonyms: Array.isArray(parsed.synonyms)
              ? parsed.synonyms.filter((s) => typeof s === 'string' && s.trim()).slice(0, 4)
              : []
          }
        ]
      }
    ]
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

  const candidates = buildWordCandidates(word);

  for (const code of order) {
    for (const candidate of candidates) {
      if (code === 'pt') {
        try {
          const ptResult = await queryDicionarioAberto(candidate, signal);
          if (ptResult) {
            saveCache(cacheKey, ptResult);
            return ptResult;
          }
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') throw err;
        }
      }

      if (code === 'en') {
        try {
          const enResult = await queryDictionaryApiDev(candidate, signal);
          if (enResult) {
            saveCache(cacheKey, enResult);
            return enResult;
          }
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') throw err;
        }
      }

      try {
        const result = await queryFreeDictionaryApi(code, candidate, signal);
        if (result) {
          saveCache(cacheKey, result);
          return result;
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
      }
    }
  }

  try {
    const aiResult = await queryGeminiDictionaryFallback(word, uiLocale, signal);
    if (aiResult) {
      saveCache(cacheKey, aiResult);
      return aiResult;
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
  }

  return null;
}
