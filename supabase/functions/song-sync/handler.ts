// Flujo de la función `song-sync` con sus dependencias inyectadas, para probarlo sin Deno,
// Supabase ni red.
import {
  BODY_MAX,
  ERROR_STATUS,
  type ErrorCode,
  type Lyrics,
  type LrclibRecord,
  type SongConfig,
  type SyncLevel,
  type VideoCandidate,
  candidatesFromDataApi,
  candidatesFromResultsPage,
  corsHeaders,
  lyricsFromLrc,
  lyricsFromPlain,
  parseLrclibRecord,
  parseRequest,
  rankVideos,
  searchResults,
  wordLyricsFromLrcmux,
  wordLyricsFromLyricsfile,
  youtubeQueries,
} from './logic.ts';

export const LRCLIB_API = 'https://lrclib.net/api';
export const LRCMUX_API = 'https://api.lrcmux.dev';
export const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';
export const YOUTUBE_WEB = 'https://www.youtube.com/results';
const USER_AGENT = 'english-learning-lyrics/1.0';
const TIMEOUT_MS = 12_000;

/** Fila de `songs` tal como la usa la función (y como la recibe Angular). */
export interface StoredSong {
  readonly id: string;
  readonly lrclibId: number | null;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly durationMs: number | null;
  readonly language: string | null;
  readonly syncLevel: SyncLevel;
  readonly lyricsSource: string;
  readonly lines: Lyrics['lines'];
  readonly coverUrl: string | null;
  readonly videoId: string | null;
  readonly videoCandidates: VideoCandidate[];
}

export interface SongStore {
  findByLrclibId(id: number): Promise<StoredSong | null>;
  findById(id: string): Promise<StoredSong | null>;
  /** Inserta (o reemplaza si otra solicitud se adelantó) la canción. */
  save(song: Omit<StoredSong, 'id'>): Promise<StoredSong>;
  updateVideos(id: string, candidates: VideoCandidate[]): Promise<void>;
}

export interface HandlerDeps {
  readonly config: SongConfig;
  /** Clave de la YouTube Data API (opcional: sin ella se usa la página de resultados). */
  readonly youtubeKey: string;
  readonly authenticate: (
    authorization: string,
  ) => Promise<{ id: string; isAnonymous: boolean } | null>;
  /** null si falta la clave secreta de Supabase. */
  readonly store: SongStore | null;
  readonly allow: (userId: string) => boolean;
  readonly fetch: typeof fetch;
  readonly parseYaml: (text: string) => unknown;
  readonly log: (entry: Record<string, unknown>) => void;
}

class Failure extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode) {
    super(code);
    this.code = code;
  }
}

export function createHandler(deps: HandlerDeps): (req: Request) => Promise<Response> {
  const { config } = deps;
  const redact = (text: string) =>
    deps.youtubeKey ? text.replaceAll(deps.youtubeKey, '[redacted]') : text;

  const get = (url: string, headers: Record<string, string> = {}) =>
    deps.fetch(url, {
      headers: { 'User-Agent': USER_AGENT, ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  async function lrclibRecord(id: number): Promise<LrclibRecord> {
    let response: Response;
    try {
      response = await get(`${LRCLIB_API}/get/${id}`);
    } catch (error) {
      deps.log({ outcome: 'lrclib-network-error', message: String(error) });
      throw new Failure('provider-error');
    }
    if (response.status === 404) throw new Failure('not-found');
    if (!response.ok) {
      deps.log({ outcome: 'lrclib-error', status: response.status });
      throw new Failure('provider-error');
    }
    const record = parseLrclibRecord(await response.json().catch(() => null));
    if (!record) throw new Failure('provider-error');
    return record;
  }

  /** Tiempos por palabra desde LRCMux (Deezer, KuGou…). Cualquier fallo: null, sin romper nada. */
  async function lrcmuxWords(record: LrclibRecord): Promise<Lyrics | null> {
    const params = new URLSearchParams({
      artist: record.artistName,
      title: record.trackName,
      level: 'word',
      strict: 'true',
      format: 'json',
    });
    if (record.albumName) params.set('album', record.albumName);
    if (record.duration) params.set('duration', String(Math.round(record.duration)));
    try {
      const response = await get(`${LRCMUX_API}/get?${params}`);
      if (!response.ok) {
        deps.log({ outcome: 'lrcmux-miss', status: response.status });
        return null;
      }
      return wordLyricsFromLrcmux(await response.json().catch(() => null));
    } catch (error) {
      deps.log({ outcome: 'lrcmux-network-error', message: String(error) });
      return null;
    }
  }

  async function bestLyrics(record: LrclibRecord): Promise<Lyrics> {
    if (record.lyricsfile) {
      let doc: unknown = null;
      try {
        doc = deps.parseYaml(record.lyricsfile);
      } catch {
        deps.log({ outcome: 'lyricsfile-invalid', lrclibId: record.id });
      }
      const words = wordLyricsFromLyricsfile(doc, 'lrclib');
      if (words) return words;
    }
    const lrcmux = await lrcmuxWords(record);
    if (lrcmux) return lrcmux;
    const synced = record.syncedLyrics ? lyricsFromLrc(record.syncedLyrics, 'lrclib') : null;
    if (synced) return synced;
    const plain = record.plainLyrics ? lyricsFromPlain(record.plainLyrics, 'lrclib') : null;
    if (plain) return plain;
    throw new Failure('not-found');
  }

  async function videosFromDataApi(query: string): Promise<VideoCandidate[] | null> {
    if (!deps.youtubeKey) return null;
    try {
      const search = await get(
        `${YOUTUBE_API}/search?${new URLSearchParams({
          part: 'snippet',
          type: 'video',
          videoEmbeddable: 'true',
          // El costo en cuota es el mismo con 1 que con 50 resultados.
          maxResults: '25',
          q: query,
          key: deps.youtubeKey,
        })}`,
      );
      if (!search.ok) {
        // 403 = cuota agotada o clave inválida: se prueba con la página de resultados.
        deps.log({ outcome: 'youtube-api-error', status: search.status });
        return null;
      }
      const searchPayload = await search.json();
      const ids = ((searchPayload?.items ?? []) as { id?: { videoId?: string } }[])
        .map((item) => item.id?.videoId)
        .filter((id): id is string => typeof id === 'string');
      let videosPayload: unknown = null;
      if (ids.length) {
        const videos = await get(
          `${YOUTUBE_API}/videos?${new URLSearchParams({
            part: 'contentDetails',
            id: ids.join(','),
            key: deps.youtubeKey,
          })}`,
        );
        if (videos.ok) videosPayload = await videos.json();
      }
      return candidatesFromDataApi(searchPayload, videosPayload);
    } catch (error) {
      deps.log({ outcome: 'youtube-api-network-error', message: redact(String(error)) });
      return null;
    }
  }

  async function videosFromWeb(query: string): Promise<VideoCandidate[]> {
    try {
      const response = await get(
        `${YOUTUBE_WEB}?${new URLSearchParams({ search_query: query, hl: 'en', gl: 'US' })}`,
        {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
          // Evita la página de consentimiento de cookies (regiones de la UE).
          Cookie: 'SOCS=CAI; CONSENT=YES+1',
        },
      );
      if (!response.ok) {
        deps.log({ outcome: 'youtube-web-error', status: response.status });
        return [];
      }
      return candidatesFromResultsPage(await response.text());
    } catch (error) {
      deps.log({ outcome: 'youtube-web-network-error', message: String(error) });
      return [];
    }
  }

  async function findVideos(
    artist: string,
    title: string,
    durationMs: number | null,
  ): Promise<VideoCandidate[]> {
    const [official, audio] = youtubeQueries(artist, title);
    const fromApi = await videosFromDataApi(official);
    const raw = fromApi?.length
      ? fromApi
      : (await Promise.all([videosFromWeb(official), videosFromWeb(audio)])).flat();
    deps.log({ outcome: 'videos', via: fromApi?.length ? 'api' : 'web', found: raw.length });
    return rankVideos(raw, artist, title, durationMs);
  }

  async function load(lrclibId: number, store: SongStore): Promise<StoredSong> {
    const cached = await store.findByLrclibId(lrclibId);
    if (cached) {
      if (cached.videoCandidates.length) return cached;
      // No se encontró video la primera vez: se vuelve a intentar.
      const candidates = await findVideos(cached.artist, cached.title, cached.durationMs);
      if (candidates.length) await store.updateVideos(cached.id, candidates);
      return { ...cached, videoCandidates: candidates, videoId: candidates[0]?.id ?? null };
    }

    const record = await lrclibRecord(lrclibId);
    if (record.instrumental) throw new Failure('instrumental');
    const lyrics = await bestLyrics(record);
    const durationMs =
      lyrics.durationMs ?? (record.duration ? Math.round(record.duration * 1000) : null);
    const candidates = await findVideos(record.artistName, record.trackName, durationMs);
    const song = await store.save({
      lrclibId: record.id,
      title: record.trackName,
      artist: record.artistName,
      album: record.albumName,
      durationMs,
      language: lyrics.language,
      syncLevel: lyrics.level,
      lyricsSource: lyrics.source,
      lines: lyrics.lines,
      coverUrl: lyrics.coverUrl,
      videoId: candidates[0]?.id ?? null,
      videoCandidates: candidates,
    });
    deps.log({
      outcome: 'loaded',
      lrclibId,
      level: lyrics.level,
      source: lyrics.source,
      lines: lyrics.lines.length,
      videos: candidates.length,
    });
    return song;
  }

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

    const started = Date.now();
    try {
      if (request.action === 'search') {
        let response: Response;
        try {
          response = await get(`${LRCLIB_API}/search?${new URLSearchParams({ q: request.query })}`);
        } catch (error) {
          deps.log({ outcome: 'lrclib-network-error', message: String(error) });
          return fail('provider-error');
        }
        if (!response.ok) {
          deps.log({ outcome: 'lrclib-error', status: response.status });
          return fail('provider-error');
        }
        const results = searchResults(await response.json().catch(() => null));
        deps.log({ outcome: 'search', results: results.length, ms: Date.now() - started });
        return json(200, { results });
      }

      if (!deps.store) {
        deps.log({ outcome: 'not-configured' });
        return fail('not-configured');
      }

      if (request.action === 'load') {
        const song = await load(request.lrclibId, deps.store);
        return json(200, { song });
      }

      // Volver a buscar videos (p. ej. si ninguno se deja insertar).
      const song = await deps.store.findById(request.songId);
      if (!song) return fail('not-found');
      const candidates = await findVideos(song.artist, song.title, song.durationMs);
      if (candidates.length) await deps.store.updateVideos(song.id, candidates);
      return json(200, { candidates });
    } catch (error) {
      if (error instanceof Failure) return fail(error.code);
      deps.log({ outcome: 'unexpected', message: redact(String(error)) });
      return fail('provider-error');
    }
  };
}
