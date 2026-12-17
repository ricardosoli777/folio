import { getKvValue, setKvValue } from './storage';

export type ExplainMode = 'explain' | 'simplify' | 'summary' | 'ask';

export interface ExplainChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const OPENAI_KEY_IDB_KEY = 'openai_api_key';
const LEGACY_OPENAI_LOCAL_KEY = 'folio.openai.key.v1';

export class ExplainApiError extends Error {
  readonly code: 'MISSING_API_KEY' | 'INVALID_API_KEY' | 'NETWORK_ERROR' | 'EXPLAIN_FAILED';

  constructor(code: 'MISSING_API_KEY' | 'INVALID_API_KEY' | 'NETWORK_ERROR' | 'EXPLAIN_FAILED') {
    super(code);
    this.code = code;
  }
}

export async function getSavedOpenAiKey(): Promise<string> {
  const idbVal = await getKvValue(OPENAI_KEY_IDB_KEY);
  if (idbVal) return idbVal.trim();

  // Migrate any legacy key once if present
  try {
    const legacy = localStorage.getItem(LEGACY_OPENAI_LOCAL_KEY)?.trim() ?? '';
    if (legacy) {
      await setKvValue(OPENAI_KEY_IDB_KEY, legacy);
      localStorage.removeItem(LEGACY_OPENAI_LOCAL_KEY);
      return legacy;
    }
  } catch {
    // ignore
  }
  return '';
}

export async function saveOpenAiKey(key: string): Promise<void> {
  await setKvValue(OPENAI_KEY_IDB_KEY, key);
  try {
    localStorage.removeItem(LEGACY_OPENAI_LOCAL_KEY);
  } catch {
    // ignore
  }
}

export async function clearOpenAiKey(): Promise<void> {
  await saveOpenAiKey('');
}

export async function requestPassageExplanation(params: {
  passage: string;
  mode: ExplainMode;
  question?: string;
  bookTitle?: string;
  pageInfo?: string;
  history?: ExplainChatMessage[];
  googleAccessToken?: string;
  locale: 'pt-BR' | 'en';
  signal?: AbortSignal;
}): Promise<{ explanation: string; model: string }> {
  const userApiKey = await getSavedOpenAiKey();

  let res: Response;
  try {
    res = await fetch('./api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        passage: params.passage,
        mode: params.mode,
        question: params.question || undefined,
        bookTitle: params.bookTitle || undefined,
        pageInfo: params.pageInfo || undefined,
        history: params.history?.length ? params.history : undefined,
        googleAccessToken: params.googleAccessToken || undefined,
        locale: params.locale,
        userApiKey: userApiKey || undefined
      })
    });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw err;
    }
    throw new ExplainApiError('NETWORK_ERROR');
  }

  const data = (await res.json().catch(() => ({}))) as {
    explanation?: string;
    model?: string;
    error?: string;
  };

  if (!res.ok) {
    if (data.error === 'MISSING_API_KEY') {
      throw new ExplainApiError('MISSING_API_KEY');
    }
    if (data.error === 'INVALID_API_KEY') {
      throw new ExplainApiError('INVALID_API_KEY');
    }
    throw new ExplainApiError('EXPLAIN_FAILED');
  }

  if (!data.explanation) {
    throw new ExplainApiError('EXPLAIN_FAILED');
  }

  return {
    explanation: data.explanation,
    model: data.model || 'gpt-6-luna'
  };
}
