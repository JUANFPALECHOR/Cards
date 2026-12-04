// Flujo de la función con sus dependencias inyectadas, para probarlo sin Deno, Supabase ni red.
import {
  type AiConfig,
  BODY_MAX,
  ERROR_STATUS,
  type ErrorCode,
  type SetContext,
  buildMnemonicBody,
  buildProviderBody,
  corsHeaders,
  mapProviderError,
  parseCompletion,
  parseMnemonic,
  parseJsonContent,
  parseRequest,
} from './logic.ts';
import { buildStoryBody, parseStory } from './story.ts';

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const PROVIDER_TIMEOUT_MS = 25_000;
/** Una historia es mucho más larga que una tarjeta: tarda más en escribirse. */
const STORY_TIMEOUT_MS = 55_000;

export interface HandlerDeps {
  readonly apiKey: string;
  readonly config: AiConfig;
  /** Usuario del JWT, o null si el token no es válido. */
  readonly authenticate: (
    authorization: string,
  ) => Promise<{ id: string; isAnonymous: boolean } | null>;
  /** Conjunto del usuario (RLS), o null si no existe o no es suyo. */
  readonly loadSetContext: (authorization: string, setId: string) => Promise<SetContext | null>;
  readonly allow: (userId: string) => boolean;
  readonly fetch: typeof fetch;
  readonly log: (entry: Record<string, unknown>) => void;
}

export function createHandler(deps: HandlerDeps): (req: Request) => Promise<Response> {
  const { apiKey, config } = deps;
  // La clave nunca debe llegar a los registros, ni siquiera dentro de un mensaje ajeno.
  const redact = (text: string) => (apiKey ? text.replaceAll(apiKey, '[redacted]') : text);

  return async (req) => {
    const cors = corsHeaders(
      req.headers.get('Origin'),
      config,
      req.headers.get('Access-Control-Request-Headers'),
    );
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    const fail = (code: ErrorCode) => json(ERROR_STATUS[code], { error: code });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return fail('method-not-allowed');

    // 1. Usuario autenticado (no anónimo), antes de leer nada más.
    const authorization = req.headers.get('Authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token || token.startsWith('sb_')) return fail('unauthorized');
    const user = await deps.authenticate(authorization);
    if (!user) return fail('unauthorized');
    if (user.isAnonymous) return fail('forbidden');

    if (!apiKey) {
      deps.log({ outcome: 'not-configured' });
      return fail('not-configured');
    }

    // 2. Entrada acotada.
    const raw = await req.text();
    if (raw.length > BODY_MAX) return fail('invalid-request');
    let body: unknown = null;
    try {
      body = JSON.parse(raw);
    } catch {
      return fail('invalid-request');
    }
    const request = parseRequest(body);
    if (typeof request === 'string') return fail(request);
    if (!deps.allow(user.id)) return fail('rate-limited');
    const context =
      request.kind !== 'story' && request.setId
        ? await deps.loadSetContext(authorization, request.setId)
        : null;

    // 3. Una sola llamada al modelo: sin reintentos que puedan cobrarse dos veces.
    const started = Date.now();
    let response: Response;
    let payload: unknown;
    try {
      response = await deps.fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'X-Title': 'English Learning',
        },
        body: JSON.stringify(
          request.kind === 'story'
            ? buildStoryBody(request, config)
            : request.kind === 'mnemonic'
              ? buildMnemonicBody(request.term, request.translation ?? '', context, config)
              : buildProviderBody(request.term, context, config),
        ),
        signal: AbortSignal.timeout(
          request.kind === 'story' ? STORY_TIMEOUT_MS : PROVIDER_TIMEOUT_MS,
        ),
      });
      payload = await response.json().catch(() => null);
    } catch (error) {
      deps.log({ outcome: 'provider-network-error', message: redact(String(error)) });
      return fail('provider-error');
    }

    // OpenRouter puede informar un error con estado 200 si falla el proveedor.
    const providerError = (payload as { error?: { code?: unknown; message?: unknown } } | null)
      ?.error;
    if (!response.ok || providerError) {
      const status = response.ok ? Number(providerError?.code) || 502 : response.status;
      const message = String(providerError?.message ?? '');
      const code = mapProviderError(status, message);
      deps.log({ outcome: code, status, model: config.model, message: redact(message) });
      return fail(code);
    }

    // Motivo de rechazo de una historia (sin su texto), para poder diagnosticarlo en el registro.
    let reason: string | undefined;
    const story = request.kind === 'story' ? storyResult(payload, request.words) : null;
    if (story && 'invalid' in story) reason = story.invalid;
    const result =
      request.kind === 'story'
        ? story && !('invalid' in story)
          ? story
          : ('invalid-response' as const)
        : request.kind === 'mnemonic'
          ? parseMnemonic(payload)
          : parseCompletion(payload);
    const usage = (payload as { usage?: Record<string, unknown> } | null)?.usage;
    deps.log({
      outcome: typeof result === 'string' ? result : 'completed',
      ...(reason && { reason }),
      kind: request.kind ?? 'card',
      model: config.model,
      promptTokens: usage?.['prompt_tokens'],
      completionTokens: usage?.['completion_tokens'],
      cost: usage?.['cost'],
      ms: Date.now() - started,
    });
    return typeof result === 'string' ? fail(result) : json(200, result);
  };
}

function storyResult(payload: unknown, words: Parameters<typeof parseStory>[1]) {
  const record = parseJsonContent(payload);
  return typeof record === 'string' ? { invalid: 'not-json' } : parseStory(record, words);
}
