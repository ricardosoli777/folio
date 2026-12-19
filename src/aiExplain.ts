import { getKvValue, setKvValue } from './storage';

export type ExplainMode = 'explain' | 'simplify' | 'summary' | 'recap' | 'ask';

export interface ExplainChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const OPENAI_KEY_IDB_KEY = 'openai_api_key';
const LEGACY_OPENAI_LOCAL_KEY = 'folio.openai.key.v1';
const OWNER_SESSION_IDB_KEY = 'folio.owner.session.v1';
const OWNER_SESSION_LOCAL_KEY = 'folio.owner.session.v1';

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

export async function getSavedOwnerSession(): Promise<string> {
  const idbVal = await getKvValue(OWNER_SESSION_IDB_KEY);
  if (idbVal) return idbVal.trim();
  try {
    return localStorage.getItem(OWNER_SESSION_LOCAL_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export async function saveOwnerSession(token: string): Promise<void> {
  const clean = token.trim();
  await setKvValue(OWNER_SESSION_IDB_KEY, clean);
  try {
    if (clean) localStorage.setItem(OWNER_SESSION_LOCAL_KEY, clean);
    else localStorage.removeItem(OWNER_SESSION_LOCAL_KEY);
  } catch {
    // ignore
  }
}

export async function clearOwnerSession(): Promise<void> {
  await saveOwnerSession('');
  try {
    await fetch('./api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'logout-owner' })
    });
  } catch {
    // ignore
  }
}

export async function activateOwnerSession(
  googleAccessToken: string
): Promise<'ok' | 'not_owner' | 'error'> {
  const tok = googleAccessToken.trim();
  if (!tok) return 'error';
  try {
    const res = await fetch('./api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: 'verify-owner',
        googleAccessToken: tok
      })
    });
    if (res.status === 403) return 'not_owner';
    if (!res.ok) return 'error';
    const data = (await res.json().catch(() => ({}))) as {
      ok?: string;
      ownerSessionToken?: string;
    };
    if (data.ownerSessionToken) {
      await saveOwnerSession(data.ownerSessionToken);
    }
    return data.ok === 'true' ? 'ok' : 'error';
  } catch {
    return 'error';
  }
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
  const [userApiKey, ownerSessionToken] = await Promise.all([
    getSavedOpenAiKey(),
    getSavedOwnerSession()
  ]);

  let res: Response;
  try {
    res = await fetch('./api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      signal: params.signal,
      body: JSON.stringify({
        passage: params.passage,
        mode: params.mode,
        question: params.question || undefined,
        bookTitle: params.bookTitle || undefined,
        pageInfo: params.pageInfo || undefined,
        history: params.history?.length ? params.history : undefined,
        googleAccessToken: params.googleAccessToken || undefined,
        ownerSessionToken: ownerSessionToken || undefined,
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
    ownerSessionToken?: string;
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

  if (data.ownerSessionToken) {
    void saveOwnerSession(data.ownerSessionToken);
  }

  return {
    explanation: data.explanation,
    model: data.model || 'gpt-6-luna'
  };
}
