import { getKvValue, setKvValue } from './storage';
import { GeminiApiError, geminiChat, getSavedGeminiKey } from './geminiApi';

export type ExplainMode = 'explain' | 'simplify' | 'summary' | 'recap' | 'ask';

export interface ExplainChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const OWNER_SESSION_IDB_KEY = 'folio.owner.session.v1';
const OWNER_SESSION_LOCAL_KEY = 'folio.owner.session.v1';

export class ExplainApiError extends Error {
  readonly code:
    | 'MISSING_API_KEY'
    | 'INVALID_API_KEY'
    | 'RATE_LIMITED'
    | 'NETWORK_ERROR'
    | 'EXPLAIN_FAILED';

  constructor(
    code: 'MISSING_API_KEY' | 'INVALID_API_KEY' | 'RATE_LIMITED' | 'NETWORK_ERROR' | 'EXPLAIN_FAILED'
  ) {
    super(code);
    this.code = code;
  }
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



function buildSystemPrompt(isEnglish: boolean): string {
  if (isEnglish) {
    return (
      'You are an attentive reading companion inside a distraction-free book reader. ' +
      'Explain passages clearly and converse naturally across follow-up questions about the book, chapter, page, or selected paragraph without filler or robotic preambles. ' +
      'Use short, conversational paragraphs when helpful. ' +
      'Write plain text for speech: avoid decorative symbols, markdown asterisks, headings and emoji.'
    );
  }
  return (
    'Você é um assistente de leitura atencioso dentro de um leitor de livros. ' +
    'Explique trechos com clareza e converse naturalmente respondendo às perguntas em sequência sobre o livro, capítulo, página ou parágrafo selecionado, em português brasileiro direto e sem saudações genéricas. ' +
    'Use parágrafos curtos e objetivos quando ajudar na compreensão. ' +
    'Escreva em texto simples, próprio para ser ouvido: evite símbolos decorativos, asteriscos de markdown, títulos e emojis.'
  );
}

function buildContextHeader(bookTitle: string, pageInfo: string, isEnglish: boolean): string {
  const parts: string[] = [];
  if (bookTitle) {
    parts.push(isEnglish ? `Book/Document: ${bookTitle}` : `Livro/Documento: ${bookTitle}`);
  }
  if (pageInfo) {
    parts.push(isEnglish ? `Location: ${pageInfo}` : `Posição: ${pageInfo}`);
  }
  return parts.length > 0 ? `${parts.join(' · ')}\n\n` : '';
}

function buildUserPrompt(
  passage: string,
  mode: ExplainMode,
  question: string,
  bookTitle: string,
  pageInfo: string,
  isEnglish: boolean
): string {
  const titleLine = buildContextHeader(bookTitle, pageInfo, isEnglish);

  if (mode === 'ask' && question) {
    return isEnglish
      ? `${titleLine}Passage:\n"""\n${passage}\n"""\n\nReader question: ${question}`
      : `${titleLine}Trecho:\n"""\n${passage}\n"""\n\nPergunta do leitor: ${question}`;
  }

  if (mode === 'simplify') {
    return isEnglish
      ? `${titleLine}Rewrite and explain this passage in very simple everyday words so anyone can grasp the core idea immediately:\n"""\n${passage}\n"""`
      : `${titleLine}Reescreva e explique este trecho em linguagem bem simples do dia a dia, para qualquer pessoa entender a ideia principal na hora:\n"""\n${passage}\n"""`;
  }

  if (mode === 'recap') {
    return isEnglish
      ? `${titleLine}The reader is returning to this book. Based on the recent pages below, create a brief NotebookLM-style recap with three short sections:\n1. Where you left off (1–2 sentences)\n2. Key ideas so far (3–4 short points)\n3. Ready to continue (1 sentence hook)\n\nRecent pages:\n"""\n${passage}\n"""`
      : `${titleLine}O leitor está retomando a leitura deste livro. Com base nas páginas recentes abaixo, faça uma breve recapitulação estilo NotebookLM em 3 blocos curtos:\n1. Onde você parou (1–2 frases)\n2. Principais ideias até aqui (3–4 pontos curtos)\n3. Gancho para continuar (1 frase direta)\n\nPáginas recentes:\n"""\n${passage}\n"""`;
  }

  if (mode === 'summary') {
    return isEnglish
      ? `${titleLine}Summarize the key points of this passage in 3 to 4 crisp points:\n"""\n${passage}\n"""`
      : `${titleLine}Resuma os pontos principais deste trecho em 3 ou 4 pontos curtos e claros:\n"""\n${passage}\n"""`;
  }

  return isEnglish
    ? `${titleLine}Explain clearly what this passage means, its key terms or context if relevant, and the takeaway:\n"""\n${passage}\n"""`
    : `${titleLine}Explique de forma clara e didática o que este trecho significa, traduzindo termos difíceis ou técnicos se houver e destacando a ideia central:\n"""\n${passage}\n"""`;
}

function sanitizeHistory(raw: ExplainChatMessage[] | undefined): ExplainChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const clean: ExplainChatMessage[] = [];
  for (const item of raw.slice(-10)) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) continue;
    if (typeof item.content !== 'string') continue;
    const text = item.content.trim().slice(0, 1500);
    if (!text) continue;
    clean.push({ role: item.role, content: text });
  }
  return clean;
}

/**
 * Runs the explanation / chat directly on the device with the user's own Google Gemini key.
 * (`googleAccessToken` is accepted for backward compatibility and ignored.)
 */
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
  const apiKey = await getSavedGeminiKey();
  if (!apiKey) {
    throw new ExplainApiError('MISSING_API_KEY');
  }

  const passage = params.passage.trim().slice(0, 12000);
  if (!passage) {
    throw new ExplainApiError('EXPLAIN_FAILED');
  }
  const question = (params.question || '').trim().slice(0, 600);
  const bookTitle = (params.bookTitle || '').trim().slice(0, 140);
  const pageInfo = (params.pageInfo || '').trim().slice(0, 80);
  const isEnglish = params.locale === 'en';
  const history = sanitizeHistory(params.history);

  const isFollowUp = params.mode === 'ask' && history.length > 0 && Boolean(question);
  let systemInstruction = buildSystemPrompt(isEnglish);

  let userMessage: string;
  let turns: ExplainChatMessage[] = [];
  if (isFollowUp) {
    const ref = isEnglish
      ? `${buildContextHeader(bookTitle, pageInfo, true)}Reference passage:\n"""\n${passage}\n"""`
      : `${buildContextHeader(bookTitle, pageInfo, false)}Trecho ou página de referência:\n"""\n${passage}\n"""`;
    systemInstruction = `${systemInstruction}\n\n${ref}`;
    turns = history;
    userMessage = question;
  } else {
    userMessage = buildUserPrompt(passage, params.mode, question, bookTitle, pageInfo, isEnglish);
  }

  try {
    const result = await geminiChat({
      apiKey,
      systemInstruction,
      history: turns,
      userMessage,
      signal: params.signal
    });
    return { explanation: result.text, model: result.model };
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    if (err instanceof GeminiApiError) {
      if (err.code === 'INVALID_API_KEY') throw new ExplainApiError('INVALID_API_KEY');
      if (err.code === 'MISSING_API_KEY') throw new ExplainApiError('MISSING_API_KEY');
      if (err.code === 'RATE_LIMITED') throw new ExplainApiError('RATE_LIMITED');
      if (err.code === 'NETWORK_ERROR') throw new ExplainApiError('NETWORK_ERROR');
    }
    throw new ExplainApiError('EXPLAIN_FAILED');
  }
}

