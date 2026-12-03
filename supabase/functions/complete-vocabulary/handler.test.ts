// Flujo completo con OpenRouter y la autenticación simulados (sin red ni claves reales).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type HandlerDeps, OPENROUTER_URL, createHandler } from './handler.ts';
import { DEFAULT_CONFIG } from './logic.ts';

const KEY = 'sk-or-test-key';
const CARD = {
  recognized: true,
  translation: 'par / extremo',
  pronunciation: 'PÍ-er',
  example: 'The VPN tunnel is down because the remote peer is unreachable.',
  note: 'El otro extremo de una conexión.',
  warning: '',
};

function setup(overrides: Partial<HandlerDeps> = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const logs: Record<string, unknown>[] = [];
  const handler = createHandler({
    apiKey: KEY,
    config: DEFAULT_CONFIG,
    authenticate: async () => ({ id: 'user-1', isAnonymous: false }),
    loadSetContext: async () => ({ name: 'Fortinet', description: null }),
    allow: () => true,
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(CARD) } }],
        }),
      );
    }) as typeof fetch,
    log: (entry) => logs.push(entry),
    ...overrides,
  });
  return { handler, calls, logs };
}

function request(body: unknown = { term: 'peer' }, authorization = 'Bearer user-jwt'): Request {
  return new Request('https://x.functions/complete-vocabulary', {
    method: 'POST',
    headers: { Authorization: authorization, Origin: 'http://localhost:4200' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const reply = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

async function result(response: Response) {
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

test('una solicitud produce una sola llamada a OpenRouter con la clave solo en la cabecera', async () => {
  const { handler, calls, logs } = setup();
  const response = await result(await handler(request()));

  assert.equal(response.status, 200);
  assert.equal(response.body['translation'], 'par / extremo');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, OPENROUTER_URL);
  assert.equal((calls[0].init.headers as Record<string, string>)['Authorization'], `Bearer ${KEY}`);
  assert.doesNotMatch(String(calls[0].init.body), /sk-or/);
  assert.doesNotMatch(JSON.stringify([logs, response.body]), /sk-or/);
});

test('sin sesión, con la clave publicable, token inválido o anónimo no llama al modelo', async () => {
  const invalid = setup({ authenticate: async () => null });
  const anonymous = setup({ authenticate: async () => ({ id: 'u', isAnonymous: true }) });
  const plain = setup();

  assert.equal((await plain.handler(request({ term: 'peer' }, ''))).status, 401);
  assert.equal(
    (await plain.handler(request({ term: 'peer' }, 'Bearer sb_publishable_x'))).status,
    401,
  );
  assert.equal((await invalid.handler(request())).status, 401);
  assert.equal((await anonymous.handler(request())).status, 403);
  assert.equal(plain.calls.length + invalid.calls.length + anonymous.calls.length, 0);
});

test('sin clave configurada responde not-configured', async () => {
  const { handler, calls } = setup({ apiKey: '' });
  const response = await result(await handler(request()));
  assert.deepEqual(response, { status: 503, body: { error: 'not-configured' } });
  assert.equal(calls.length, 0);
});

test('clave incorrecta, sin créditos o límite de solicitudes: errores propios sin detalles', async () => {
  const cases = [
    [401, 'not-configured'],
    [402, 'provider-credits'],
    [429, 'provider-busy'],
    [500, 'provider-error'],
  ] as const;
  for (const [status, code] of cases) {
    const { handler, logs } = setup({
      fetch: reply(status, { error: { code: status, message: `bad ${KEY}` } }),
    });
    const response = await result(await handler(request()));
    assert.deepEqual(response.body, { error: code });
    assert.doesNotMatch(JSON.stringify(logs), /sk-or/);
  }
});

test('error de conexión con OpenRouter: sin reintentos', async () => {
  let attempts = 0;
  const { handler } = setup({
    fetch: (async () => {
      attempts++;
      throw new TypeError('network down');
    }) as typeof fetch,
  });
  const response = await result(await handler(request()));
  assert.deepEqual(response, { status: 502, body: { error: 'provider-error' } });
  assert.equal(attempts, 1);
});

test('respuesta inválida del modelo y error dentro de un 200', async () => {
  const garbage = setup({
    fetch: reply(200, { choices: [{ message: { content: 'hola' } }] }),
  });
  const embedded = setup({ fetch: reply(200, { error: { code: 429, message: 'busy' } }) });
  assert.deepEqual((await result(await garbage.handler(request()))).body, {
    error: 'invalid-response',
  });
  assert.deepEqual((await result(await embedded.handler(request()))).body, {
    error: 'provider-busy',
  });
});

test('valida la entrada y el límite por usuario antes de gastar', async () => {
  const ok = setup();
  const limited = setup({ allow: () => false });

  assert.equal((await ok.handler(request('{'))).status, 400);
  assert.equal((await ok.handler(request({ term: 'a'.repeat(101) }))).status, 400);
  assert.equal((await ok.handler(request({ term: 'a', pad: 'x'.repeat(2000) }))).status, 400);
  assert.equal((await limited.handler(request())).status, 429);
  assert.equal(ok.calls.length + limited.calls.length, 0);
});

test('responde el preflight CORS y rechaza otros métodos', async () => {
  const { handler } = setup();
  const preflight = await handler(
    new Request('https://x', { method: 'OPTIONS', headers: { Origin: 'http://localhost:4200' } }),
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'http://localhost:4200');
  assert.equal((await handler(new Request('https://x'))).status, 405);
});

test('kind = mnemonic pide el truco y devuelve solo { mnemonic }', async () => {
  const { handler, calls } = setup({
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: 'stop',
              message: { content: JSON.stringify({ recognized: true, mnemonic: 'Truco PEER.' }) },
            },
          ],
        }),
      );
    }) as typeof fetch,
  });
  const response = await result(
    await handler(request({ term: 'peer', kind: 'mnemonic', translation: 'par' })),
  );
  assert.deepEqual(response, { status: 200, body: { mnemonic: 'Truco PEER.' } });
  assert.match(String(calls[0].init.body), /vocabulary_mnemonic/);
});
