export const config = { runtime: 'edge' };

type ExplainMode = 'explain' | 'simplify' | 'summary' | 'ask';

interface ExplainBody {
  passage?: unknown;
  question?: unknown;
  mode?: unknown;
  bookTitle?: unknown;
  locale?: unknown;
  userApiKey?: unknown;
}

interface OpenAiErrorPayload {
  error?: {
    message?: string;
    code?: string;
    type?: string;
  };
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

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
      'Explain book passages clearly, accurately, and directly in plain language without filler or robotic preambles. ' +
      'Use short paragraphs or bullet points when helpful.'
    );
  }
  return (
    'Você é um assistente de leitura atencioso dentro de um leitor de livros. ' +
    'Explique trechos em português brasileiro claro, natural e direto, sem enrolação nem saudações genéricas. ' +
    'Use parágrafos curtos ou tópicos objetivos quando ajudar na compreensão.'
  );
}

function buildUserPrompt(
  passage: string,
  mode: ExplainMode,
  question: string,
  bookTitle: string,
  isEnglish: boolean
): string {
  const titleLine = bookTitle
    ? isEnglish
      ? `Book/Document: ${bookTitle}\n\n`
      : `Livro/Documento: ${bookTitle}\n\n`
    : '';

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

async function callOpenAiChat(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  useLegacyMaxTokens: boolean
): Promise<Response> {
  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  };

  if (useLegacyMaxTokens) {
    payload.max_tokens = 480;
  } else {
    payload.max_completion_tokens = 480;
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
  const serverKey = runtimeEnv?.OPENAI_API_KEY?.trim() || '';
  const userKey = typeof body.userApiKey === 'string' ? body.userApiKey.trim() : '';
  const apiKey = serverKey || userKey;

  if (!apiKey) {
    return jsonResponse({ error: 'MISSING_API_KEY' }, 400);
  }

  const rawPassage = typeof body.passage === 'string' ? body.passage.trim() : '';
  if (!rawPassage) {
    return jsonResponse({ error: 'MISSING_PASSAGE' }, 400);
  }

  const passage = rawPassage.slice(0, 4500);
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 400) : '';
  const bookTitle = typeof body.bookTitle === 'string' ? body.bookTitle.trim().slice(0, 140) : '';
  const locale = body.locale === 'en' ? 'en' : 'pt-BR';
  const mode: ExplainMode =
    body.mode === 'simplify' || body.mode === 'summary' || body.mode === 'ask'
      ? body.mode
      : 'explain';

  const configuredModel = runtimeEnv?.OPENAI_MODEL?.trim();
  const models = Array.from(
    new Set(
      [configuredModel, 'gpt-6-luna', 'gpt-5.4-nano', 'gpt-4o-mini'].filter(
        (m): m is string => Boolean(m)
      )
    )
  );

  const isEnglish = locale === 'en';
  const systemPrompt = buildSystemPrompt(isEnglish);
  const userPrompt = buildUserPrompt(passage, mode, question, bookTitle, isEnglish);

  for (const model of models) {
    try {
      let res = await callOpenAiChat(apiKey, model, systemPrompt, userPrompt, false);

      if (res.status === 400) {
        const errBody = (await res.clone().json().catch(() => null)) as OpenAiErrorPayload | null;
        const msg = (errBody?.error?.message || '').toLowerCase();
        if (msg.includes('max_completion_tokens')) {
          res = await callOpenAiChat(apiKey, model, systemPrompt, userPrompt, true);
        }
      }

      if (res.status === 401) {
        return jsonResponse({ error: 'INVALID_API_KEY' }, 401);
      }

      if (res.status === 404 || res.status === 400) {
        const errBody = (await res.json().catch(() => null)) as OpenAiErrorPayload | null;
        const code = errBody?.error?.code || '';
        const msg = (errBody?.error?.message || '').toLowerCase();
        if (
          res.status === 404 ||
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

      return jsonResponse({ explanation, model }, 200);
    } catch {
      return jsonResponse({ error: 'EXPLAIN_FAILED' }, 502);
    }
  }

  return jsonResponse({ error: 'EXPLAIN_FAILED' }, 502);
}
