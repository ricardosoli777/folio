export const config = { runtime: 'edge' };

type ExplainMode = 'explain' | 'simplify' | 'summary' | 'ask';

interface ExplainBody {
  passage?: unknown;
  question?: unknown;
  mode?: unknown;
  bookTitle?: unknown;
  pageInfo?: unknown;
  locale?: unknown;
  userApiKey?: unknown;
  googleAccessToken?: unknown;
  history?: unknown;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAiErrorPayload {
  error?: {
    message?: string;
    code?: string;
    type?: string;
  };
}

interface OpenAiChatResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

type Provider = 'openrouter' | 'openai';

function jsonResponse(body: Record<string, string>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function buildSystemPrompt(isEnglish: boolean): string {
  if (isEnglish) {
    return (
      'You are an attentive reading companion inside a distraction-free book reader. ' +
      'Explain passages clearly and converse naturally across follow-up questions about the book, chapter, page, or selected paragraph without filler or robotic preambles. ' +
      'Use short, conversational paragraphs when helpful.'
    );
  }
  return (
    'Você é um assistente de leitura atencioso dentro de um leitor de livros. ' +
    'Explique trechos com clareza e converse naturalmente respondendo às perguntas em sequência sobre o livro, capítulo, página ou parágrafo selecionado, em português brasileiro direto e sem saudações genéricas. ' +
    'Use parágrafos curtos e objetivos quando ajudar na compreensão.'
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

  if (mode === 'summary') {
    return isEnglish
      ? `${titleLine}Summarize the key points of this passage in 3 to 4 crisp bullet points:\n"""\n${passage}\n"""`
      : `${titleLine}Resuma os pontos principais deste trecho em 3 ou 4 tópicos curtos e claros:\n"""\n${passage}\n"""`;
  }

  return isEnglish
    ? `${titleLine}Explain clearly what this passage means, its key terms or context if relevant, and the takeaway:\n"""\n${passage}\n"""`
    : `${titleLine}Explique de forma clara e didática o que este trecho significa, traduzindo termos difíceis ou técnicos se houver e destacando a ideia central:\n"""\n${passage}\n"""`;
}

function sanitizeHistory(raw: unknown): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(raw)) return [];
  const clean: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const item of raw.slice(-10)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { role?: unknown; content?: unknown };
    if (rec.role !== 'user' && rec.role !== 'assistant') continue;
    if (typeof rec.content !== 'string') continue;
    const text = rec.content.trim().slice(0, 1500);
    if (!text) continue;
    clean.push({ role: rec.role, content: text });
  }
  return clean;
}

async function verifyGoogleEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      user?: { emailAddress?: unknown };
    } | null;
    const email = typeof data?.user?.emailAddress === 'string' ? data.user.emailAddress.trim().toLowerCase() : '';
    return email || null;
  } catch {
    return null;
  }
}

async function callOpenAiChat(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  useLegacyMaxTokens: boolean
): Promise<Response> {
  const payload: Record<string, unknown> = {
    model,
    messages
  };

  if (useLegacyMaxTokens) {
    payload.max_tokens = 620;
  } else {
    payload.max_completion_tokens = 620;
  }

  return fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload)
  });
}

async function callOpenRouterChat(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  refererOrigin: string
): Promise<Response> {
  return fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': refererOrigin || 'https://leitor-pdf-papel.vercel.app',
      'X-Title': 'Folio'
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 620
    })
  });
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  let body: ExplainBody;
  try {
    body = (await request.json()) as ExplainBody;
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400);
  }

  const runtimeEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env;
  const serverOpenRouterKey = runtimeEnv?.OPENROUTER_API_KEY?.trim() || '';
  const serverOpenAiKey = runtimeEnv?.OPENAI_API_KEY?.trim() || '';
  const ownerEmailsRaw = runtimeEnv?.FOLIO_OWNER_EMAIL?.trim() || '';
  const userKey = typeof body.userApiKey === 'string' ? body.userApiKey.trim() : '';
  const googleAccessToken =
    typeof body.googleAccessToken === 'string' ? body.googleAccessToken.trim() : '';

  let provider: Provider;
  let apiKey = '';

  if (userKey) {
    provider = userKey.startsWith('sk-or-') ? 'openrouter' : 'openai';
    apiKey = userKey;
  } else {
    const allowedEmails = ownerEmailsRaw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    const hasServerKey = Boolean(serverOpenRouterKey || serverOpenAiKey);

    if (!hasServerKey || allowedEmails.length === 0 || !googleAccessToken) {
      return jsonResponse({ error: 'MISSING_API_KEY' }, 400);
    }

    const verifiedEmail = await verifyGoogleEmail(googleAccessToken);
    if (!verifiedEmail || !allowedEmails.includes(verifiedEmail)) {
      return jsonResponse({ error: 'MISSING_API_KEY' }, 400);
    }

    if (serverOpenRouterKey) {
      provider = 'openrouter';
      apiKey = serverOpenRouterKey;
    } else {
      provider = 'openai';
      apiKey = serverOpenAiKey;
    }
  }

  const rawPassage = typeof body.passage === 'string' ? body.passage.trim() : '';
  if (!rawPassage) {
    return jsonResponse({ error: 'MISSING_PASSAGE' }, 400);
  }

  const passage = rawPassage.slice(0, 4500);
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 400) : '';
  const bookTitle = typeof body.bookTitle === 'string' ? body.bookTitle.trim().slice(0, 140) : '';
  const pageInfo = typeof body.pageInfo === 'string' ? body.pageInfo.trim().slice(0, 80) : '';
  const locale = body.locale === 'en' ? 'en' : 'pt-BR';
  const mode: ExplainMode =
    body.mode === 'simplify' || body.mode === 'summary' || body.mode === 'ask'
      ? body.mode
      : 'explain';
  const history = sanitizeHistory(body.history);

  const models =
    provider === 'openrouter'
      ? Array.from(
          new Set(
            [
              runtimeEnv?.OPENROUTER_MODEL?.trim(),
              'openrouter/free',
              'meta-llama/llama-3.3-70b-instruct:free',
              'google/gemma-3-27b-it:free'
            ].filter((m): m is string => Boolean(m))
          )
        )
      : Array.from(
          new Set(
            [
              runtimeEnv?.OPENAI_MODEL?.trim(),
              'gpt-6-luna',
              'gpt-5.4-nano',
              'gpt-4o-mini'
            ].filter((m): m is string => Boolean(m))
          )
        );

  const isEnglish = locale === 'en';
  const systemPrompt = buildSystemPrompt(isEnglish);
  const messages: ChatMessage[] =
    mode === 'ask' && history.length > 0 && question
      ? [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: isEnglish
              ? `${buildContextHeader(bookTitle, pageInfo, true)}Reference passage:\n"""\n${passage}\n"""`
              : `${buildContextHeader(bookTitle, pageInfo, false)}Trecho ou página de referência:\n"""\n${passage}\n"""`
          },
          ...history,
          { role: 'user', content: question }
        ]
      : [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: buildUserPrompt(passage, mode, question, bookTitle, pageInfo, isEnglish)
          }
        ];

  const refererOrigin = request.headers.get('origin') || 'https://leitor-pdf-papel.vercel.app';

  for (const model of models) {
    try {
      let res =
        provider === 'openrouter'
          ? await callOpenRouterChat(apiKey, model, messages, refererOrigin)
          : await callOpenAiChat(apiKey, model, messages, false);

      if (provider === 'openai' && res.status === 400) {
        const errBody = (await res.clone().json().catch(() => null)) as OpenAiErrorPayload | null;
        const msg = (errBody?.error?.message || '').toLowerCase();
        if (msg.includes('max_completion_tokens')) {
          res = await callOpenAiChat(apiKey, model, messages, true);
        }
      }

      if (res.status === 401) {
        return jsonResponse({ error: 'INVALID_API_KEY' }, 401);
      }

      if (
        res.status === 404 ||
        res.status === 400 ||
        (provider === 'openrouter' && (res.status === 429 || res.status === 502 || res.status === 503))
      ) {
        const errBody = (await res.json().catch(() => null)) as OpenAiErrorPayload | null;
        const code = errBody?.error?.code || '';
        const msg = (errBody?.error?.message || '').toLowerCase();
        if (
          res.status === 404 ||
          (provider === 'openrouter' && (res.status === 429 || res.status === 502 || res.status === 503)) ||
          code === 'model_not_found' ||
          msg.includes('model')
        ) {
          continue;
        }
        return jsonResponse({ error: 'EXPLAIN_FAILED' }, 502);
      }

      if (!res.ok) {
        return jsonResponse({ error: 'EXPLAIN_FAILED' }, 502);
      }

      const data = (await res.json()) as OpenAiChatResponse;
      const explanation = data.choices?.[0]?.message?.content?.trim();
      if (!explanation) {
        continue;
      }

      const usedModel = (typeof data.model === 'string' && data.model.trim()) || model;
      return jsonResponse({ explanation, model: usedModel }, 200);
    } catch {
      continue;
    }
  }

  return jsonResponse({ error: 'EXPLAIN_FAILED' }, 502);
}
