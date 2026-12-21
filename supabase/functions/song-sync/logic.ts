// Lógica pura de la función `song-sync`: sin APIs de Deno ni de red, para probarla aislada.
//
// Fuentes, de mejor a peor:
//   1. LRCLIB `lyricsfile` con tiempos por palabra.
//   2. LRCMux (Deezer, KuGou…) con tiempos por palabra.
//   3. LRCLIB `syncedLyrics`: tiempos por línea (Angular estima cada palabra dentro de la línea).
//   4. LRCLIB `plainLyrics`: letra sin tiempos.

export interface SongConfig {
  /** Máximo de solicitudes por usuario y minuto en cada instancia (freno ante bucles). */
  readonly perMinuteLimit: number;
  readonly allowedOrigins: readonly string[];
}

export const DEFAULT_CONFIG: SongConfig = {
  perMinuteLimit: 30,
  allowedOrigins: ['http://localhost:4200', 'https://cards-eight-orcin.vercel.app'],
};

export function readConfig(env: (name: string) => string | undefined): SongConfig {
  const origins = (env('AI_ALLOWED_ORIGINS') ?? env('PRONOUNCE_ALLOWED_ORIGINS'))
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return {
    ...DEFAULT_CONFIG,
    allowedOrigins: origins?.length ? origins : DEFAULT_CONFIG.allowedOrigins,
  };
}

export type ErrorCode =
  | 'invalid-request'
  | 'unauthorized'
  | 'forbidden'
  | 'method-not-allowed'
  | 'rate-limited'
  | 'not-found'
  | 'instrumental'
  | 'not-configured'
  | 'provider-error';

export const ERROR_STATUS: Record<ErrorCode, number> = {
  'invalid-request': 400,
  unauthorized: 401,
  forbidden: 403,
  'method-not-allowed': 405,
  'rate-limited': 429,
  'not-found': 404,
  instrumental: 422,
  'not-configured': 503,
  'provider-error': 502,
};

export const BODY_MAX = 1000;
export const QUERY_MAX = 120;
export const SEARCH_LIMIT = 12;
export const VIDEO_CANDIDATES = 10;

// ---------------------------------------------------------------------------------------------
// Solicitud
// ---------------------------------------------------------------------------------------------

export type SongRequest =
  | { readonly action: 'search'; readonly query: string }
  | { readonly action: 'load'; readonly lrclibId: number }
  | { readonly action: 'videos'; readonly songId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseRequest(body: unknown): SongRequest | 'invalid-request' {
  if (typeof body !== 'object' || body === null) return 'invalid-request';
  const { action, query, lrclibId, songId } = body as Record<string, unknown>;
  if (action === 'search') {
    if (typeof query !== 'string') return 'invalid-request';
    const text = query.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!text || text.length > QUERY_MAX || !/[\p{L}\p{N}]/u.test(text)) return 'invalid-request';
    return { action, query: text };
  }
  if (action === 'load') {
    return typeof lrclibId === 'number' && Number.isSafeInteger(lrclibId) && lrclibId > 0
      ? { action, lrclibId }
      : 'invalid-request';
  }
  if (action === 'videos') {
    return typeof songId === 'string' && UUID.test(songId)
      ? { action, songId: songId.toLowerCase() }
      : 'invalid-request';
  }
  return 'invalid-request';
}

// ---------------------------------------------------------------------------------------------
// Letra normalizada (lo que se guarda en songs.lines)
// ---------------------------------------------------------------------------------------------

export type SyncLevel = 'word' | 'line' | 'none';

export interface LyricWord {
  readonly start: number;
  readonly end: number;
  /** Texto tal cual (incluye el espacio final si la fuente lo trae). */
  readonly text: string;
}

export interface LyricLine {
  readonly start: number | null;
  readonly end: number | null;
  /** Vacío = pausa instrumental entre estrofas. */
  readonly text: string;
  readonly words: LyricWord[] | null;
}

export interface Lyrics {
  readonly level: SyncLevel;
  readonly source: string;
  readonly lines: LyricLine[];
  readonly durationMs: number | null;
  readonly language: string | null;
  readonly coverUrl: string | null;
}

const LINE_MAX = 600;
const LINES_MAX = 800;
const WORDS_PER_LINE_MAX = 120;
const MAX_MS = 7_200_000;

const isMs = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_MS;

const clean = (text: string) => text.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');

/**
 * Completa y ordena las palabras de una línea: cada palabra termina donde empieza la siguiente
 * (o donde termina la línea) y nunca antes de empezar.
 */
function finishWords(
  raw: { start: number; end: number | null; text: string }[],
  lineEnd: number | null,
): LyricWord[] {
  const sorted = raw
    .filter((word) => word.text.trim().length > 0)
    .slice(0, WORDS_PER_LINE_MAX)
    .sort((a, b) => a.start - b.start);
  return sorted.map((word, index) => {
    const next = sorted[index + 1]?.start ?? null;
    const fallback = next ?? lineEnd ?? word.start + 600;
    let end = word.end ?? fallback;
    if (next !== null && end > next) end = next;
    if (end <= word.start) end = Math.max(word.start + 80, fallback);
    return { start: Math.round(word.start), end: Math.round(end), text: clean(word.text) };
  });
}

/** Cierra cada línea: si no trae fin, termina donde empieza la siguiente (o su última palabra). */
function finishLines(lines: LyricLine[]): LyricLine[] {
  const timed = lines
    .filter((line) => line.start !== null)
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  return timed.map((line, index) => {
    if (line.end !== null) return line;
    const lastWord = line.words?.at(-1)?.end ?? null;
    const next = timed[index + 1]?.start ?? null;
    return { ...line, end: lastWord ?? next };
  });
}

function hasWordTimes(lines: LyricLine[]): boolean {
  const withText = lines.filter((line) => line.text.trim());
  const withWords = withText.filter((line) => line.words && line.words.length > 0);
  return withText.length > 0 && withWords.length / withText.length >= 0.8;
}

/**
 * Formato `lyricsfile` (YAML de LRCLIB y LRCMux), ya convertido a objeto:
 *   { metadata: { duration_ms, language, instrumental },
 *     lines: [{ text, start_ms, end_ms, words: [{ text, start_ms, end_ms? }] }] }
 * Devuelve null si no trae tiempos por palabra en casi todas las líneas.
 */
export function wordLyricsFromLyricsfile(doc: unknown, source: string): Lyrics | null {
  if (typeof doc !== 'object' || doc === null) return null;
  const { metadata, lines } = doc as { metadata?: unknown; lines?: unknown };
  if (!Array.isArray(lines) || lines.length === 0) return null;
  const meta = (typeof metadata === 'object' && metadata !== null ? metadata : {}) as Record<
    string,
    unknown
  >;

  const out: LyricLine[] = [];
  for (const raw of lines.slice(0, LINES_MAX)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const { text, start_ms, end_ms, words } = raw as Record<string, unknown>;
    if (!isMs(start_ms)) continue;
    const end = isMs(end_ms) && end_ms > start_ms ? end_ms : null;
    const parsedWords = Array.isArray(words)
      ? words.flatMap((word) => {
          if (typeof word !== 'object' || word === null) return [];
          const w = word as Record<string, unknown>;
          return typeof w['text'] === 'string' && isMs(w['start_ms'])
            ? [
                {
                  start: w['start_ms'],
                  end: isMs(w['end_ms']) ? w['end_ms'] : null,
                  text: w['text'].slice(0, 100),
                },
              ]
            : [];
        })
      : [];
    const finished = parsedWords.length ? finishWords(parsedWords, end) : null;
    const lineText =
      typeof text === 'string' && text.trim()
        ? clean(text).slice(0, LINE_MAX)
        : (finished?.map((word) => word.text).join('') ?? '');
    out.push({ start: Math.round(start_ms), end, text: lineText.trim(), words: finished });
  }

  const finished = finishLines(out);
  if (!hasWordTimes(finished)) return null;
  return {
    level: 'word',
    source,
    lines: finished,
    durationMs:
      isMs(meta['duration_ms']) && meta['duration_ms'] >= 1000 ? meta['duration_ms'] : null,
    language: typeof meta['language'] === 'string' ? meta['language'].slice(0, 10) : null,
    coverUrl: null,
  };
}

/**
 * Respuesta JSON de LRCMux `/get`:
 *   { track: { duration (s), cover: { medium } }, meta: { level, source: { id } },
 *     lines: [{ text, start, end, words: [{ text, start, end }] }] }
 */
export function wordLyricsFromLrcmux(payload: unknown): Lyrics | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const { track, meta, lines } = payload as Record<string, unknown>;
  const metaRecord = (meta ?? {}) as { level?: unknown; source?: { id?: unknown } };
  if (metaRecord.level !== 'word' || !Array.isArray(lines)) return null;
  const sourceId = typeof metaRecord.source?.id === 'string' ? metaRecord.source.id : 'unknown';
  const doc = {
    metadata: {},
    lines: lines.map((line) => {
      const l = (line ?? {}) as Record<string, unknown>;
      return {
        text: l['text'],
        start_ms: l['start'],
        end_ms: l['end'],
        words: Array.isArray(l['words'])
          ? l['words'].map((word) => {
              const w = (word ?? {}) as Record<string, unknown>;
              return { text: w['text'], start_ms: w['start'], end_ms: w['end'] };
            })
          : null,
      };
    }),
  };
  const lyrics = wordLyricsFromLyricsfile(doc, `lrcmux:${sourceId.slice(0, 20)}`);
  if (!lyrics) return null;
  const t = (track ?? {}) as { duration?: unknown; cover?: { medium?: unknown } };
  const seconds = typeof t.duration === 'number' && t.duration > 0 ? t.duration : null;
  const cover = t.cover?.medium;
  return {
    ...lyrics,
    durationMs: seconds ? Math.round(seconds * 1000) : null,
    coverUrl:
      typeof cover === 'string' && cover.startsWith('https://') && cover.length <= 500
        ? cover
        : null,
  };
}

const LRC_TIME = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const LRC_WORD = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;

function lrcMs(min: string, sec: string, frac: string | undefined): number {
  const fraction = frac ? Number(frac.padEnd(3, '0').slice(0, 3)) : 0;
  return Number(min) * 60_000 + Number(sec) * 1000 + fraction;
}

/**
 * LRC con tiempos por línea (`[mm:ss.xx] texto`), varias marcas por línea y `[offset:±ms]`.
 * Si las líneas traen marcas por palabra (`<mm:ss.xx>`, LRC mejorado) también se aprovechan.
 */
export function lyricsFromLrc(lrc: string, source: string): Lyrics | null {
  let offset = 0;
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/).slice(0, LINES_MAX * 2)) {
    const offsetTag = rawLine.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
    if (offsetTag) {
      // En LRC un offset positivo adelanta la letra.
      offset = -Number(offsetTag[1]);
      continue;
    }
    const stamps = [...rawLine.matchAll(LRC_TIME)];
    if (!stamps.length) continue;
    const body = rawLine.replace(LRC_TIME, '');
    const wordStamps = [...body.matchAll(LRC_WORD)];
    const text = clean(body.replace(LRC_WORD, '')).trim().slice(0, LINE_MAX);

    for (const stamp of stamps) {
      const start = lrcMs(stamp[1], stamp[2], stamp[3]);
      let words: LyricWord[] | null = null;
      if (wordStamps.length && stamps.length === 1) {
        const pieces = body.split(LRC_WORD);
        // split con grupos: [antes, min, sec, frac, texto, min, sec, frac, texto…]
        const raw: { start: number; end: number | null; text: string }[] = [];
        for (let i = 1; i + 1 < pieces.length; i += 4) {
          raw.push({
            start: lrcMs(pieces[i], pieces[i + 1], pieces[i + 2]),
            end: null,
            text: pieces[i + 3] ?? '',
          });
        }
        words = finishWords(raw, null);
        if (!words.length) words = null;
      }
      lines.push({ start, end: null, text, words });
    }
  }
  if (!lines.length) return null;
  const shifted = lines.map((line) => ({
    ...line,
    start: line.start === null ? null : Math.max(0, line.start + offset),
    words:
      line.words?.map((word) => ({
        ...word,
        start: Math.max(0, word.start + offset),
        end: Math.max(0, word.end + offset),
      })) ?? null,
  }));
  const finished = finishLines(shifted);
  const level: SyncLevel = hasWordTimes(finished) ? 'word' : 'line';
  return {
    level,
    source,
    lines: level === 'word' ? finished : finished.map((line) => ({ ...line, words: null })),
    durationMs: null,
    language: null,
    coverUrl: null,
  };
}

export function lyricsFromPlain(plain: string, source: string): Lyrics | null {
  const lines = plain
    .split(/\r?\n/)
    .slice(0, LINES_MAX)
    .map((line) => ({
      start: null,
      end: null,
      text: clean(line).trim().slice(0, LINE_MAX),
      words: null,
    }));
  if (!lines.some((line) => line.text)) return null;
  return { level: 'none', source, lines, durationMs: null, language: null, coverUrl: null };
}

// ---------------------------------------------------------------------------------------------
// LRCLIB
// ---------------------------------------------------------------------------------------------

export interface LrclibRecord {
  readonly id: number;
  readonly trackName: string;
  readonly artistName: string;
  readonly albumName: string | null;
  /** En segundos. */
  readonly duration: number | null;
  readonly instrumental: boolean;
  readonly hasWordSync: boolean;
  readonly plainLyrics: string | null;
  readonly syncedLyrics: string | null;
  readonly lyricsfile: string | null;
}

export function parseLrclibRecord(value: unknown): LrclibRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (typeof r['id'] !== 'number' || typeof r['trackName'] !== 'string') return null;
  if (typeof r['artistName'] !== 'string') return null;
  const str = (key: string) => (typeof r[key] === 'string' && r[key] ? (r[key] as string) : null);
  return {
    id: r['id'],
    trackName: r['trackName'].trim().slice(0, 300) || 'Sin título',
    artistName: r['artistName'].trim().slice(0, 300) || 'Desconocido',
    albumName: str('albumName')?.slice(0, 300) ?? null,
    duration: typeof r['duration'] === 'number' && r['duration'] > 0 ? r['duration'] : null,
    instrumental: r['instrumental'] === true,
    hasWordSync: r['hasWordSync'] === true,
    plainLyrics: str('plainLyrics'),
    syncedLyrics: str('syncedLyrics'),
    lyricsfile: str('lyricsfile'),
  };
}

export interface SearchResult {
  readonly lrclibId: number;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly durationMs: number | null;
  readonly sync: SyncLevel;
}

const syncOf = (record: LrclibRecord): SyncLevel =>
  record.hasWordSync && record.lyricsfile ? 'word' : record.syncedLyrics ? 'line' : 'none';

const SYNC_RANK: Record<SyncLevel, number> = { word: 2, line: 1, none: 0 };

export const normalizeKey = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Resultados de búsqueda de LRCLIB: sin instrumentales ni letras vacías y una sola versión por
 * artista + título (la de mejor sincronización; si empatan, la primera que dio LRCLIB).
 */
export function searchResults(payload: unknown): SearchResult[] {
  if (!Array.isArray(payload)) return [];
  const best = new Map<string, LrclibRecord>();
  for (const item of payload) {
    const record = parseLrclibRecord(item);
    if (!record || record.instrumental || (!record.plainLyrics && !record.syncedLyrics)) continue;
    const key = `${normalizeKey(record.artistName)}|${normalizeKey(record.trackName)}`;
    const current = best.get(key);
    if (!current || SYNC_RANK[syncOf(record)] > SYNC_RANK[syncOf(current)]) {
      best.set(key, record);
    }
  }
  return [...best.values()].slice(0, SEARCH_LIMIT).map((record) => ({
    lrclibId: record.id,
    title: record.trackName,
    artist: record.artistName,
    album: record.albumName,
    durationMs: record.duration ? Math.round(record.duration * 1000) : null,
    sync: syncOf(record),
  }));
}

// ---------------------------------------------------------------------------------------------
// YouTube
// ---------------------------------------------------------------------------------------------

export interface VideoCandidate {
  readonly id: string;
  readonly title: string;
  readonly channel: string;
  readonly durationMs: number | null;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Búsquedas de una canción. La primera encuentra el video oficial (el que más se deja insertar);
 * la segunda, el audio, que suele durar lo mismo que la letra.
 */
export function youtubeQueries(artist: string, title: string): [string, string] {
  const base = `${artist} ${title}`.replace(/\s+/g, ' ').trim().slice(0, 190);
  return [base, `${base} audio`];
}

/** Canal del propio artista: «Adele», «EminemMusic», «Queen Official», «EdSheeranVEVO». */
export function isArtistChannel(channel: string, artist: string): boolean {
  const compact = (text: string) => normalizeKey(text).replace(/^the /, '').replaceAll(' ', '');
  const owner = compact(channel);
  // «Artista feat. Otro», «Artista, Otro»: también vale el canal del primero.
  const main = artist.split(/\s*(?:,|;|&|\bfeat\b|\bft\b|\bfeaturing\b)/i)[0];
  return [compact(artist), compact(main)].some(
    (name) =>
      name.length > 0 &&
      owner.startsWith(name) &&
      /^(vevo|official|oficial|music|tv|channel|explicit)*$/.test(owner.slice(name.length)),
  );
}

/** «PT4M27S» → 267000. */
export function isoDurationMs(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = value.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const [, d, h, m, s] = match.map((part) => Number(part ?? 0));
  const ms = (((d * 24 + h) * 60 + m) * 60 + s) * 1000;
  return ms > 0 ? ms : null;
}

/** «4:27» o «1:02:03» → milisegundos. */
export function clockDurationMs(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{1,2}(:\d{2}){1,2}$/.test(value.trim())) return null;
  const ms =
    value
      .trim()
      .split(':')
      .reduce((total, part) => total * 60 + Number(part), 0) * 1000;
  return ms > 0 ? ms : null;
}

/** Candidatos de la YouTube Data API: `search.list` + `videos.list` (duraciones). */
export function candidatesFromDataApi(search: unknown, videos: unknown): VideoCandidate[] {
  const durations = new Map<string, number | null>();
  for (const item of ((videos as { items?: unknown[] } | null)?.items ?? []) as Record<
    string,
    unknown
  >[]) {
    const details = item['contentDetails'] as { duration?: unknown } | undefined;
    if (typeof item['id'] === 'string') durations.set(item['id'], isoDurationMs(details?.duration));
  }
  return (
    ((search as { items?: unknown[] } | null)?.items ?? []) as Record<string, unknown>[]
  ).flatMap((item) => {
    const id = (item['id'] as { videoId?: unknown } | undefined)?.videoId;
    const snippet = (item['snippet'] ?? {}) as { title?: unknown; channelTitle?: unknown };
    if (typeof id !== 'string' || !VIDEO_ID.test(id)) return [];
    return [
      {
        id,
        title: decodeEntities(String(snippet.title ?? '')).slice(0, 200),
        channel: decodeEntities(String(snippet.channelTitle ?? '')).slice(0, 100),
        durationMs: durations.get(id) ?? null,
      },
    ];
  });
}

/** Candidatos de la página de resultados de youtube.com (objeto `ytInitialData`). */
export function candidatesFromResultsPage(html: string): VideoCandidate[] {
  const start = html.indexOf('ytInitialData = ');
  if (start < 0) return [];
  const end = html.indexOf(';</script>', start);
  if (end < 0) return [];
  let data: unknown;
  try {
    data = JSON.parse(html.slice(start + 'ytInitialData = '.length, end));
  } catch {
    return [];
  }
  const found: VideoCandidate[] = [];
  const walk = (node: unknown, depth: number) => {
    if (found.length >= 20 || depth > 40 || typeof node !== 'object' || node === null) return;
    const renderer = (node as { videoRenderer?: Record<string, unknown> }).videoRenderer;
    if (renderer) {
      const id = renderer['videoId'];
      const runs = (key: string) =>
        ((renderer[key] as { runs?: { text?: unknown }[] } | undefined)?.runs ?? [])
          .map((run) => String(run.text ?? ''))
          .join('');
      const length = (renderer['lengthText'] as { simpleText?: unknown } | undefined)?.simpleText;
      if (typeof id === 'string' && VIDEO_ID.test(id)) {
        found.push({
          id,
          title: runs('title').slice(0, 200),
          channel: runs('ownerText').slice(0, 100),
          durationMs: clockDurationMs(length),
        });
      }
      return;
    }
    for (const value of Object.values(node)) walk(value, depth + 1);
  };
  walk(data, 0);
  return found;
}

const AVOID =
  /\b(live|en vivo|cover|karaoke|instrumental|remix|sped ?up|slowed|reverb|8d|nightcore|reaction|tutorial|lesson|acoustic|piano|guitar|drum|bass boosted|1 hour|loop|mashup|edit)\b/i;

/**
 * Ordena los videos: primero los del canal del artista, porque las copias de terceros suelen estar
 * reclamadas y YouTube no deja reproducirlas fuera de su sitio (error 150). Entre ellos gana el que
 * dura lo mismo que la letra (así los tiempos coinciden) y el audio antes que el videoclip (suele
 * tener una introducción que desplaza la letra).
 */
export function rankVideos(
  candidates: VideoCandidate[],
  artist: string,
  title: string,
  durationMs: number | null,
): VideoCandidate[] {
  const songTitle = normalizeKey(title);
  const songText = `${artist} ${title}`;
  const seen = new Set<string>();
  return (
    candidates
      .filter((candidate) => !seen.has(candidate.id) && seen.add(candidate.id))
      .map((candidate, index) => {
        const videoTitle = normalizeKey(candidate.title);
        const hasTitle = !!songTitle && videoTitle.includes(songTitle);
        const avoid = AVOID.test(candidate.title) && !AVOID.test(songText);
        // Sin el título, un video del artista es otra canción; en vivo o remix, otra versión.
        const official = hasTitle && !avoid && isArtistChannel(candidate.channel, artist);
        const topic =
          hasTitle &&
          !avoid &&
          isArtistChannel(candidate.channel.replace(/\s*-\s*topic$/i, ''), artist);
        let score = -index; // a igualdad, el orden de YouTube
        if (durationMs && candidate.durationMs) {
          const delta = Math.abs(candidate.durationMs - durationMs);
          score +=
            delta <= 2000
              ? 40
              : delta <= 5000
                ? 25
                : delta <= 12_000
                  ? 8
                  : -Math.min(official ? 20 : 60, delta / 1000);
        }
        if (hasTitle) score += 15;
        if (official) score += 90;
        else if (topic) score += 45; // audio subido por YouTube: dura igual, pero a veces se bloquea
        if (/\b(official audio|audio oficial|audio)\b/.test(videoTitle)) score += 10;
        if (/\b(lyrics?|letra)\b/.test(videoTitle)) score += 5;
        if (/\b(official (music )?video|videoclip|music video)\b/.test(videoTitle)) score -= 5;
        if (avoid) score -= 50;
        return { candidate, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, VIDEO_CANDIDATES)
      // Textos cortos: la lista completa cabe en el límite de `songs.video_candidates`.
      .map(({ candidate }) => ({
        ...candidate,
        title: candidate.title.slice(0, 120),
        channel: candidate.channel.slice(0, 60),
      }))
  );
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

// ---------------------------------------------------------------------------------------------
// Infraestructura
// ---------------------------------------------------------------------------------------------

export function createRateLimiter(perMinute: number, now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return (userId: string): boolean => {
    const since = now() - 60_000;
    const recent = (hits.get(userId) ?? []).filter((time) => time > since);
    const allowed = recent.length < perMinute;
    if (allowed) recent.push(now());
    hits.set(userId, recent);
    return allowed;
  };
}

/** CORS solo para los orígenes permitidos (la protección real es el JWT). */
export function corsHeaders(
  origin: string | null,
  config: SongConfig,
  requestedHeaders: string | null = null,
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      requestedHeaders ?? 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && config.allowedOrigins.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}
