// Flujo completo de song-sync con red, autenticación y base de datos simuladas.
// Las letras de prueba son inventadas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  type HandlerDeps,
  LRCLIB_API,
  LRCMUX_API,
  type SongStore,
  type StoredSong,
  YOUTUBE_API,
  YOUTUBE_WEB,
  createHandler,
} from './handler.ts';
import { DEFAULT_CONFIG } from './logic.ts';

const RECORD = {
  id: 7,
  trackName: 'Paper Boats',
  artistName: 'The Nobodies',
  albumName: 'Rain',
  duration: 200,
  instrumental: false,
  hasWordSync: false,
  plainLyrics: 'Paper boats tonight\nSailing down the street',
  syncedLyrics: '[00:01.00]Paper boats tonight\n[00:04.00]Sailing down the street',
  lyricsfile: null as string | null,
};

const RESULTS_PAGE = `<script>var ytInitialData = ${JSON.stringify({
  a: [
    {
      videoRenderer: {
        videoId: 'webvideo001',
        title: { runs: [{ text: 'Paper Boats (Audio)' }] },
        ownerText: { runs: [{ text: 'The Nobodies' }] },
        lengthText: { simpleText: '3:20' },
      },
    },
  ],
})};</script>`;

type Route = (url: string) => Response | Promise<Response>;

function memoryStore(initial: StoredSong[] = []) {
  const rows = [...initial];
  const store: SongStore = {
    findByLrclibId: async (id) => rows.find((row) => row.lrclibId === id) ?? null,
    findById: async (id) => rows.find((row) => row.id === id) ?? null,
    save: async (song) => {
      const row = { ...song, id: `song-${rows.length + 1}` };
      rows.push(row);
      return row;
    },
    updateVideos: async (id, candidates) => {
      const index = rows.findIndex((row) => row.id === id);
      rows[index] = {
        ...rows[index],
        videoCandidates: candidates,
        videoId: candidates[0]?.id ?? null,
      };
    },
  };
  return { store, rows };
}

function setup(route: Route, overrides: Partial<HandlerDeps> = {}) {
  const urls: string[] = [];
  const logs: Record<string, unknown>[] = [];
  const memory = memoryStore();
  const handler = createHandler({
    config: DEFAULT_CONFIG,
    youtubeKey: '',
    authenticate: async () => ({ id: 'user-1', isAnonymous: false }),
    store: memory.store,
    allow: () => true,
    fetch: (async (url: string) => {
      urls.push(String(url));
      return route(String(url));
    }) as typeof fetch,
    parseYaml: (text) => JSON.parse(text),
    log: (entry) => logs.push(entry),
    ...overrides,
  });
  return { handler, urls, logs, rows: memory.rows };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function request(body: unknown, authorization = 'Bearer user-jwt'): Request {
  return new Request('https://x.functions/song-sync', {
    method: 'POST',
    headers: { Authorization: authorization, Origin: 'http://localhost:4200' },
    body: JSON.stringify(body),
  });
}

async function result(response: Response) {
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

/** LRCLIB con tiempos por línea, LRCMux sin resultado y la página de YouTube. */
const defaultRoute: Route = (url) => {
  if (url.startsWith(`${LRCLIB_API}/get/7`)) return json(RECORD);
  if (url.startsWith(`${LRCLIB_API}/search`)) return json([RECORD]);
  if (url.startsWith(LRCMUX_API)) return json({ title: 'Not Found' }, 404);
  if (url.startsWith(YOUTUBE_WEB)) return new Response(RESULTS_PAGE);
  return json({}, 500);
};

test('sin sesión válida no llama a ninguna fuente', async () => {
  const plain = setup(defaultRoute);
  const invalid = setup(defaultRoute, { authenticate: async () => null });
  const anonymous = setup(defaultRoute, {
    authenticate: async () => ({ id: 'u', isAnonymous: true }),
  });
  const body = { action: 'search', query: 'paper boats' };
  assert.equal((await plain.handler(request(body, ''))).status, 401);
  assert.equal((await plain.handler(request(body, 'Bearer sb_publishable_x'))).status, 401);
  assert.equal((await invalid.handler(request(body))).status, 401);
  assert.equal((await anonymous.handler(request(body))).status, 403);
  assert.equal(plain.urls.length + invalid.urls.length + anonymous.urls.length, 0);
});

test('search consulta solo LRCLIB (ni YouTube ni LRCMux)', async () => {
  const { handler, urls } = setup(defaultRoute);
  const response = await result(await handler(request({ action: 'search', query: 'paper boats' })));
  assert.equal(response.status, 200);
  assert.equal(response.body.results.length, 1);
  assert.equal(response.body.results[0].sync, 'line');
  assert.deepEqual(urls, [`${LRCLIB_API}/search?q=paper+boats`]);
});

test('load: sin tiempos por palabra cae a LRC por línea, busca video y lo guarda', async () => {
  const { handler, urls, rows } = setup(defaultRoute);
  const response = await result(await handler(request({ action: 'load', lrclibId: 7 })));

  assert.equal(response.status, 200);
  const song = response.body.song;
  assert.equal(song.syncLevel, 'line');
  assert.equal(song.lyricsSource, 'lrclib');
  assert.equal(song.durationMs, 200000);
  assert.equal(song.videoId, 'webvideo001');
  assert.equal(song.lines.length, 2);
  assert.equal(rows.length, 1);
  assert.ok(urls.some((url) => url.startsWith(LRCMUX_API)));
  assert.ok(urls.some((url) => url.startsWith(YOUTUBE_WEB)));
});

test('load: con lyricsfile por palabra no consulta LRCMux', async () => {
  const lyricsfile = JSON.stringify({
    metadata: { duration_ms: 199000 },
    lines: [
      {
        text: 'Paper boats',
        start_ms: 1000,
        words: [
          { text: 'Paper ', start_ms: 1000 },
          { text: 'boats', start_ms: 1400 },
        ],
      },
    ],
  });
  const { handler, urls } = setup((url) =>
    url.startsWith(`${LRCLIB_API}/get/7`)
      ? json({ ...RECORD, hasWordSync: true, lyricsfile })
      : defaultRoute(url),
  );
  const { body } = await result(await handler(request({ action: 'load', lrclibId: 7 })));
  assert.equal(body.song.syncLevel, 'word');
  assert.equal(body.song.durationMs, 199000);
  assert.ok(!urls.some((url) => url.startsWith(LRCMUX_API)));
});

test('load: usa los tiempos por palabra de LRCMux y su portada', async () => {
  const { handler } = setup((url) =>
    url.startsWith(LRCMUX_API)
      ? json({
          track: { duration: 200, cover: { medium: 'https://img.example/c.jpg' } },
          meta: { level: 'word', source: { id: 'kugou' } },
          lines: [
            {
              text: 'Paper boats',
              start: 1000,
              end: 2000,
              words: [
                { text: 'Paper ', start: 1000, end: 1400 },
                { text: 'boats', start: 1400, end: 2000 },
              ],
            },
          ],
        })
      : defaultRoute(url),
  );
  const { body } = await result(await handler(request({ action: 'load', lrclibId: 7 })));
  assert.equal(body.song.syncLevel, 'word');
  assert.equal(body.song.lyricsSource, 'lrcmux:kugou');
  assert.equal(body.song.coverUrl, 'https://img.example/c.jpg');
});

test('load: la segunda vez sale de la caché sin llamar a nadie', async () => {
  const { handler, urls } = setup(defaultRoute);
  await handler(request({ action: 'load', lrclibId: 7 }));
  const before = urls.length;
  const response = await result(await handler(request({ action: 'load', lrclibId: 7 })));
  assert.equal(response.status, 200);
  assert.equal(urls.length, before);
});

test('load: con clave usa la Data API (solo videos insertables) y no la página web', async () => {
  const { handler, urls } = setup(
    (url) => {
      if (url.startsWith(`${YOUTUBE_API}/search`)) {
        return json({
          items: [
            {
              id: { videoId: 'apivideo001' },
              snippet: { title: 'Paper Boats', channelTitle: 'The Nobodies - Topic' },
            },
          ],
        });
      }
      if (url.startsWith(`${YOUTUBE_API}/videos`)) {
        return json({ items: [{ id: 'apivideo001', contentDetails: { duration: 'PT3M20S' } }] });
      }
      return defaultRoute(url);
    },
    { youtubeKey: 'yt-secret' },
  );
  const { body } = await result(await handler(request({ action: 'load', lrclibId: 7 })));
  assert.equal(body.song.videoId, 'apivideo001');
  assert.equal(body.song.videoCandidates[0].durationMs, 200000);
  assert.ok(urls.some((url) => url.includes('videoEmbeddable=true')));
  assert.ok(!urls.some((url) => url.startsWith(YOUTUBE_WEB)));
});

test('load: si la Data API falla (cuota) usa la página web y no filtra la clave', async () => {
  const { handler, urls, logs } = setup(
    (url) =>
      url.startsWith(YOUTUBE_API)
        ? json({ error: { message: 'quota yt-secret' } }, 403)
        : defaultRoute(url),
    { youtubeKey: 'yt-secret' },
  );
  const { body } = await result(await handler(request({ action: 'load', lrclibId: 7 })));
  assert.equal(body.song.videoId, 'webvideo001');
  assert.ok(urls.some((url) => url.startsWith(YOUTUBE_WEB)));
  assert.doesNotMatch(JSON.stringify(logs), /yt-secret/);
});

test('load: canción inexistente, instrumental o LRCLIB caído', async () => {
  const missing = setup((url) => (url.startsWith(LRCLIB_API) ? json({}, 404) : defaultRoute(url)));
  const instrumental = setup((url) =>
    url.startsWith(`${LRCLIB_API}/get/7`)
      ? json({ ...RECORD, instrumental: true })
      : defaultRoute(url),
  );
  const down = setup((url) => {
    if (url.startsWith(LRCLIB_API)) throw new Error('offline');
    return defaultRoute(url);
  });
  assert.equal((await missing.handler(request({ action: 'load', lrclibId: 7 }))).status, 404);
  assert.equal((await instrumental.handler(request({ action: 'load', lrclibId: 7 }))).status, 422);
  assert.equal((await down.handler(request({ action: 'load', lrclibId: 7 }))).status, 502);
});

test('load sin clave secreta de Supabase: not-configured (la búsqueda sí funciona)', async () => {
  const { handler } = setup(defaultRoute, { store: null });
  assert.equal((await handler(request({ action: 'load', lrclibId: 7 }))).status, 503);
  assert.equal((await handler(request({ action: 'search', query: 'paper' }))).status, 200);
});

test('videos: vuelve a buscar y actualiza la caché', async () => {
  const { handler, rows } = setup(defaultRoute);
  const loaded = await result(await handler(request({ action: 'load', lrclibId: 7 })));
  rows[0] = { ...rows[0], id: 'a0000000-0000-4000-8000-000000000000' };
  const response = await result(
    await handler(request({ action: 'videos', songId: 'a0000000-0000-4000-8000-000000000000' })),
  );
  assert.equal(loaded.status, 200);
  assert.equal(response.status, 200);
  assert.equal(response.body.candidates[0].id, 'webvideo001');
  assert.equal(
    (await handler(request({ action: 'videos', songId: 'b0000000-0000-4000-8000-000000000000' })))
      .status,
    404,
  );
});

test('límite por minuto y métodos', async () => {
  const limited = setup(defaultRoute, { allow: () => false });
  assert.equal((await limited.handler(request({ action: 'search', query: 'x1' }))).status, 429);
  const { handler } = setup(defaultRoute);
  const options = await handler(
    new Request('https://x.functions/song-sync', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    }),
  );
  assert.equal(options.status, 204);
  assert.equal(options.headers.get('Access-Control-Allow-Origin'), 'http://localhost:4200');
  assert.equal(
    (await handler(new Request('https://x.functions/song-sync', { method: 'GET' }))).status,
    405,
  );
});
