// Ejecutar con: node --test supabase/functions/complete-vocabulary/*.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  TERM_MAX,
  buildMnemonicBody,
  buildProviderBody,
  cleanPronunciation,
  corsHeaders,
  createRateLimiter,
  mapProviderError,
  parseCompletion,
  parseMnemonic,
  parseRequest,
  readConfig,
} from './logic.ts';

const completion = (content: unknown, finish = 'stop') => ({
  choices: [
    {
      finish_reason: finish,
      message: { content: typeof content === 'string' ? content : JSON.stringify(content) },
    },
  ],
});

const CARD = {
  recognized: true,
  translation: 'rendimiento / tasa de transferencia',
  pronunciation: 'THRÚ-put',
  example: 'The firewall throughput drops when SSL inspection is enabled.',
  note: 'Cantidad de datos que realmente pasa por segundo.',
  warning: '',
};

test('acepta término y conjunto; limita la longitud y exige letras', () => {
  const setId = '6704E229-8E15-40A3-9395-6046B31480F0';
  assert.deepEqual(parseRequest({ term: '  routing   table ', setId }), {
    term: 'routing table',
    setId: setId.toLowerCase(),
  });
  assert.deepEqual(parseRequest({ term: 'peer', setId: 'x' }), { term: 'peer', setId: null });
  assert.equal(parseRequest({ term: '   ' }), 'invalid-request');
  assert.equal(parseRequest({ term: '123' }), 'invalid-request');
  assert.equal(parseRequest({ term: 42 }), 'invalid-request');
  assert.equal(parseRequest(null), 'invalid-request');
  assert.equal(parseRequest({ term: 'a'.repeat(TERM_MAX + 1) }), 'term-too-long');
});

test('el modelo y los orígenes salen del entorno, con valores seguros por defecto', () => {
  assert.deepEqual(
    readConfig(() => undefined),
    DEFAULT_CONFIG,
  );
  const env: Record<string, string> = {
    OPENROUTER_MODEL: 'google/gemini-3.1-flash-lite',
    PRONOUNCE_ALLOWED_ORIGINS: 'https://ejemplo.app',
  };
  const config = readConfig((name) => env[name]);
  assert.equal(config.model, 'google/gemini-3.1-flash-lite');
  assert.deepEqual(config.allowedOrigins, ['https://ejemplo.app']);
  assert.equal(readConfig(() => 'no es un modelo').model, DEFAULT_CONFIG.model);
});

test('pide JSON estructurado, salida acotada y el conjunto como contexto', () => {
  const body = buildProviderBody(
    'peer',
    { name: 'Fortinet NSE', description: null },
    DEFAULT_CONFIG,
  ) as {
    max_tokens: number;
    response_format: { type: string };
    messages: { role: string; content: string }[];
  };
  assert.equal(body.max_tokens, DEFAULT_CONFIG.maxOutputTokens);
  assert.equal(body.response_format.type, 'json_schema');
  assert.deepEqual(JSON.parse(body.messages[1].content), {
    term: 'peer',
    studySet: { name: 'Fortinet NSE', description: null },
  });
  assert.match(body.messages[0].content, /MAYÚSCULAS/);
  assert.match(body.messages[0].content, /Sin IPA/);
});

test('valida la respuesta y devuelve solo los campos esperados', () => {
  assert.deepEqual(parseCompletion(completion({ ...CARD, extra: 'x' })), {
    translation: CARD.translation,
    pronunciation: 'THRÚ-put',
    example: CARD.example,
    note: CARD.note,
    warning: null,
  });
  const fenced = parseCompletion(completion('```json\n' + JSON.stringify(CARD) + '\n```'));
  assert.equal(typeof fenced, 'object');
  const ambiguous = parseCompletion(completion({ ...CARD, warning: 'También significa mirar.' }));
  assert.equal((ambiguous as { warning: string }).warning, 'También significa mirar.');
});

test('rechaza respuestas inválidas del modelo', () => {
  assert.equal(parseCompletion(null), 'invalid-response');
  assert.equal(parseCompletion({ choices: [] }), 'invalid-response');
  assert.equal(parseCompletion(completion('no es JSON')), 'invalid-response');
  assert.equal(parseCompletion(completion(CARD, 'length')), 'invalid-response');
  assert.equal(parseCompletion(completion({ ...CARD, translation: '' })), 'invalid-response');
  assert.equal(parseCompletion(completion({ ...CARD, example: 3 })), 'invalid-response');
  assert.equal(
    parseCompletion(completion({ ...CARD, note: 'a'.repeat(1001) })),
    'invalid-response',
  );
});

test('una palabra no reconocida no produce definiciones', () => {
  assert.equal(parseCompletion(completion({ ...CARD, recognized: false })), 'unknown-term');
});

test('la pronunciación exige sílaba tónica en mayúsculas y nada de IPA', () => {
  assert.equal(cleanPronunciation('di-VÁIS'), 'di-VÁIS');
  assert.equal(cleanPronunciation('/RÁU-ting/'), 'RÁU-ting');
  assert.equal(cleanPronunciation('ráu-ting'), null);
  assert.equal(cleanPronunciation('ˈθruːpʊt'), null);
  assert.equal(cleanPronunciation('PÍ-ər'), null);
  // El resto de la tarjeta sigue siendo útil.
  const result = parseCompletion(completion({ ...CARD, pronunciation: '/ˈruːtɪŋ/' }));
  assert.equal((result as { pronunciation: null }).pronunciation, null);
});

test('traduce los errores de OpenRouter', () => {
  assert.equal(mapProviderError(401, 'No auth credentials found'), 'not-configured');
  assert.equal(mapProviderError(404, 'No endpoints found'), 'not-configured');
  assert.equal(mapProviderError(402, 'Insufficient credits'), 'provider-credits');
  assert.equal(mapProviderError(403, 'Key limit exceeded'), 'provider-credits');
  assert.equal(mapProviderError(429, 'Rate limited'), 'provider-busy');
  assert.equal(mapProviderError(502, 'down'), 'provider-error');
});

test('frena ráfagas por usuario y se recupera al pasar el minuto', () => {
  let time = 0;
  const allow = createRateLimiter(2, () => time);
  assert.deepEqual([allow('a'), allow('a'), allow('a'), allow('b')], [true, true, false, true]);
  time = 61_000;
  assert.equal(allow('a'), true);
});

test('CORS: solo refleja orígenes permitidos', () => {
  const header = 'Access-Control-Allow-Origin';
  assert.equal(
    corsHeaders('https://cards-eight-orcin.vercel.app', DEFAULT_CONFIG)[header],
    'https://cards-eight-orcin.vercel.app',
  );
  assert.equal(corsHeaders('https://otro.sitio', DEFAULT_CONFIG)[header], undefined);
});

test('el truco para recordar exige la traducción y no cambia el modo por defecto', () => {
  assert.deepEqual(parseRequest({ term: 'luggage', kind: 'mnemonic', translation: ' equipaje ' }), {
    term: 'luggage',
    setId: null,
    kind: 'mnemonic',
    translation: 'equipaje',
  });
  assert.deepEqual(parseRequest({ term: 'luggage', kind: 'card' }), {
    term: 'luggage',
    setId: null,
  });
  assert.equal(parseRequest({ term: 'luggage', kind: 'mnemonic' }), 'invalid-request');
  assert.equal(
    parseRequest({ term: 'luggage', kind: 'otro', translation: 'x' }),
    'invalid-request',
  );
  assert.equal(
    parseRequest({ term: 'luggage', kind: 'mnemonic', translation: 'x'.repeat(201) }),
    'invalid-request',
  );
});

test('el cuerpo del truco lleva término y traducción como datos, con esquema estricto', () => {
  const body = buildMnemonicBody('luggage', 'equipaje', null, DEFAULT_CONFIG) as {
    messages: { role: string; content: string }[];
    response_format: { json_schema: { strict: boolean } };
  };
  assert.deepEqual(JSON.parse(body.messages[1].content), {
    term: 'luggage',
    translation: 'equipaje',
  });
  assert.equal(body.response_format.json_schema.strict, true);
});

test('valida el truco devuelto por el modelo', () => {
  assert.deepEqual(
    parseMnemonic(completion({ recognized: true, mnemonic: '  Tu  EQUIPAJE pide su LUGAR. ' })),
    { mnemonic: 'Tu EQUIPAJE pide su LUGAR.' },
  );
  assert.equal(parseMnemonic(completion({ recognized: false, mnemonic: '' })), 'unknown-term');
  assert.equal(parseMnemonic(completion({ recognized: true, mnemonic: '' })), 'invalid-response');
  assert.equal(
    parseMnemonic(completion({ recognized: true, mnemonic: 'x'.repeat(401) })),
    'invalid-response',
  );
  assert.equal(parseMnemonic(completion('{roto', 'stop')), 'invalid-response');
  assert.equal(
    parseMnemonic(completion({ recognized: true, mnemonic: 'a' }, 'length')),
    'invalid-response',
  );
});
