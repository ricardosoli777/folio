declare const process: { env?: Record<string, string | undefined> };

type ExplainMode = 'explain' | 'simplify' | 'summary' | 'recap' | 'ask';

const OWNER_COOKIE_NAME = 'folio_owner';
const OWNER_SESSION_TTL_SEC = 180 * 24 * 60 * 60;

interface ExplainBody {
  action?: unknown;
  passage?: unknown;
  question?: unknown;
  mode?: unknown;
  bookTitle?: unknown;
  pageInfo?: unknown;
  locale?: unknown;
  userApiKey?: unknown;
  googleAccessToken?: unknown;
  ownerSessionToken?: unknown;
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

function jsonResponse(
  body: Record<string, string>,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  return new Response(JSON.stringify(body), { status, headers });
}

function getServerConfig() {
  const env = typeof process !== 'undefined' ? process.env : undefined;
  const serverOpenRouterKey = env?.OPENROUTER_API_KEY?.trim() || '';
  const serverOpenAiKey = env?.OPENAI_API_KEY?.trim() || '';
  const ownerEmailsRaw = env?.FOLIO_OWNER_EMAIL?.trim() || '';
  const openRouterModel = env?.OPENROUTER_MODEL?.trim() || '';
  const openAiModel = env?.OPENAI_MODEL?.trim() || '';
  const allowedEmails = ownerEmailsRaw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const primaryServerKey = serverOpenRouterKey || serverOpenAiKey;
  const secretMaterial = primaryServerKey && ownerEmailsRaw ? `${primaryServerKey}:${ownerEmailsRaw}` : '';

  return {
    serverOpenRouterKey,
    serverOpenAiKey,
    primaryServerKey,
    ownerEmailsRaw,
    allowedEmails,
    secretMaterial,
    openRouterModel,
    openAiModel
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function deriveSigningKey(secretMaterial: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    enc.encode(`folio-owner-v1:${secretMaterial}`)
  );
  return globalThis.crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function createOwnerSessionToken(email: string, secretMaterial: string): Promise<string> {
  const enc = new TextEncoder();
  const payload = JSON.stringify({
    email: email.trim().toLowerCase(),
    exp: Date.now() + OWNER_SESSION_TTL_SEC * 1000
  });
  const payloadB64 = bytesToBase64Url(enc.encode(payload));
  const key = await deriveSigningKey(secretMaterial);
  const sigBuf = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

async function verifyOwnerSessionToken(
  token: string,
  allowedEmails: string[],
  secretMaterial: string
): Promise<string | null> {
  if (!token || !secretMaterial || allowedEmails.length === 0) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const providedSig = base64UrlToBytes(parts[1]);
  if (!providedSig) return null;

  try {
    const enc = new TextEncoder();
    const key = await deriveSigningKey(secretMaterial);
    const expectedSigBuf = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(parts[0]));
    const expectedSig = new Uint8Array(expectedSigBuf);
    if (expectedSig.length !== providedSig.length) return null;

    let diff = 0;
    for (let i = 0; i < expectedSig.length; i++) {
      diff |= expectedSig[i] ^ providedSig[i];
    }
    if (diff !== 0) return null;

    const payloadBytes = base64UrlToBytes(parts[0]);
    if (!payloadBytes) return null;
    const decoded = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      email?: unknown;
      exp?: unknown;
    };
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return null;
    const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    if (!email || !allowedEmails.includes(email)) return null;
    return email;
  } catch {
    return null;
  }
}

function parseCookie(request: Request, name: string): string {
  const header = request.headers.get('cookie') || '';
  if (!header) return '';
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) {
      const raw = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return '';
}

function buildOwnerCookieHeader(token: string): string {
  return `${OWNER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${OWNER_SESSION_TTL_SEC}`;
}

function buildClearOwnerCookieHeader(): string {
  return `${OWNER_COOKIE_NAME}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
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

  if (mode === 'recap') {
    return isEnglish
      ? `${titleLine}The reader is returning to this book. Based on the recent pages below, create a brief NotebookLM-style recap with three short sections:\n1. **Where you left off** (1–2 sentences)\n2. **Key ideas so far** (3–4 short bullet points)\n3. **Ready to continue** (1 sentence hook)\n\nRecent pages:\n"""\n${passage}\n"""`
      : `${titleLine}O leitor está retomando a leitura deste livro. Com base nas páginas recentes abaixo, faça uma breve recapitulação estilo NotebookLM em 3 blocos curtos:\n1. **Onde você parou** (1–2 frases)\n2. **Principais ideias até aqui** (3–4 tópicos curtos)\n3. **Gancho para continuar** (1 frase direta)\n\nPáginas recentes:\n"""\n${passage}\n"""`;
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
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        user?: { emailAddress?: unknown };
      } | null;
      const email =
        typeof data?.user?.emailAddress === 'string'
          ? data.user.emailAddress.trim().toLowerCase()
          : '';
      if (email) return email;
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (!userInfoRes.ok) return null;
    const info = (await userInfoRes.json().catch(() => null)) as { email?: unknown } | null;
    const email = typeof info?.email === 'string' ? info.email.trim().toLowerCase() : '';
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
      max_tokens: 1400
    })
  });
}

export async function GET(request: Request): Promise<Response> {
  const cfg = getServerConfig();
  const hasServerConfig = Boolean(cfg.primaryServerKey && cfg.allowedEmails.length > 0);
  const cookieToken = parseCookie(request, OWNER_COOKIE_NAME);
  const ownerEmail = hasServerConfig
    ? await verifyOwnerSessionToken(cookieToken, cfg.allowedEmails, cfg.secretMaterial)
    : null;

  return jsonResponse(
    {
      serverConfigured: String(hasServerConfig),
      ownerAuthenticated: String(Boolean(ownerEmail))
    },
    200
  );
}

export async function POST(request: Request): Promise<Response> {
  let body: ExplainBody;
  try {
    body = (await request.json()) as ExplainBody;
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400);
  }

  const cfg = getServerConfig();
  const googleAccessToken =
    typeof body.googleAccessToken === 'string' ? body.googleAccessToken.trim() : '';

  if (body.action === 'logout-owner') {
    return jsonResponse(
      { ok: 'true' },
      200,
      { 'Set-Cookie': buildClearOwnerCookieHeader() }
    );
  }

  if (body.action === 'verify-owner') {
    if (!cfg.primaryServerKey || cfg.allowedEmails.length === 0) {
      return jsonResponse({ error: 'MISSING_API_KEY' }, 400);
    }
    if (!googleAccessToken) {
      return jsonResponse({ error: 'MISSING_GOOGLE_TOKEN' }, 400);
    }
    const verifiedEmail = await verifyGoogleEmail(googleAccessToken);
    if (!verifiedEmail) {
      return jsonResponse({ error: 'INVALID_GOOGLE_TOKEN' }, 401);
    }
    if (!cfg.allowedEmails.includes(verifiedEmail)) {
      return jsonResponse({ error: 'NOT_OWNER' }, 403);
    }
    const ownerSessionToken = await createOwnerSessionToken(verifiedEmail, cfg.secretMaterial);
    return jsonResponse(
      { ok: 'true', ownerSessionToken },
      200,
      { 'Set-Cookie': buildOwnerCookieHeader(ownerSessionToken) }
    );
  }

  const userKey = typeof body.userApiKey === 'string' ? body.userApiKey.trim() : '';
  const cookieToken = parseCookie(request, OWNER_COOKIE_NAME);
  const bodyOwnerToken =
    typeof body.ownerSessionToken === 'string' ? body.ownerSessionToken.trim() : '';

  let provider: Provider;
  let apiKey = '';
  let mintedOwnerToken = '';
  let cookieHeaderToSet = '';

  let ownerVerified = false;
  if (cfg.primaryServerKey && cfg.allowedEmails.length > 0) {
    const cookieEmail = cookieToken
      ? await verifyOwnerSessionToken(cookieToken, cfg.allowedEmails, cfg.secretMaterial)
      : null;
    const bodyEmail =
      !cookieEmail && bodyOwnerToken
        ? await verifyOwnerSessionToken(bodyOwnerToken, cfg.allowedEmails, cfg.secretMaterial)
        : null;

    if (cookieEmail) {
      ownerVerified = true;
    } else if (bodyEmail) {
      ownerVerified = true;
      cookieHeaderToSet = buildOwnerCookieHeader(bodyOwnerToken);
    } else if (googleAccessToken) {
      const verifiedEmail = await verifyGoogleEmail(googleAccessToken);
      if (verifiedEmail && cfg.allowedEmails.includes(verifiedEmail)) {
        ownerVerified = true;
        mintedOwnerToken = await createOwnerSessionToken(verifiedEmail, cfg.secretMaterial);
        cookieHeaderToSet = buildOwnerCookieHeader(mintedOwnerToken);
      }
    }
  }

  if (ownerVerified) {
    if (cfg.serverOpenRouterKey) {
      provider = 'openrouter';
      apiKey = cfg.serverOpenRouterKey;
    } else {
      provider = 'openai';
      apiKey = cfg.serverOpenAiKey;
    }
  } else if (userKey) {
    provider = userKey.startsWith('sk-or-') ? 'openrouter' : 'openai';
    apiKey = userKey;
  } else {
    return jsonResponse({ error: 'MISSING_API_KEY' }, 400);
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
    body.mode === 'simplify' ||
    body.mode === 'summary' ||
    body.mode === 'recap' ||
    body.mode === 'ask'
      ? body.mode
      : 'explain';
  const history = sanitizeHistory(body.history);

  const models =
    provider === 'openrouter'
      ? Array.from(
          new Set(
            [
              cfg.openRouterModel,
              'nvidia/nemotron-3.5-super-vl:free',
              'google/gemma-4-26b-a4b-it:free',
              'nvidia/nemotron-3.5-lightning:free',
              'openrouter/free',
              'google/gemma-4-31b-it:free'
            ].filter((m): m is string => Boolean(m))
          )
        )
      : Array.from(
          new Set(
            [
              cfg.openAiModel,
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
      const responseBody: Record<string, string> = { explanation, model: usedModel };
      if (mintedOwnerToken) {
        responseBody.ownerSessionToken = mintedOwnerToken;
      }
      return jsonResponse(
        responseBody,
        200,
        cookieHeaderToSet ? { 'Set-Cookie': cookieHeaderToSet } : undefined
      );
    } catch {
      continue;
    }
  }

  return jsonResponse({ error: 'EXPLAIN_FAILED' }, 502);
}
