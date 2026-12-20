/** Tipos de Música con letra (iguales a los que guarda la Edge Function `song-sync`). */

/** word = cada palabra trae su tiempo; line = solo cada línea; none = letra sin tiempos. */
export type SyncLevel = 'word' | 'line' | 'none';

export interface LyricWord {
  readonly start: number;
  readonly end: number;
  /** Texto tal cual (puede incluir el espacio final). */
  readonly text: string;
}

export interface LyricLine {
  readonly start: number | null;
  readonly end: number | null;
  /** Vacío = pausa instrumental. */
  readonly text: string;
  readonly words: readonly LyricWord[] | null;
}

export interface VideoCandidate {
  readonly id: string;
  readonly title: string;
  readonly channel: string;
  readonly durationMs: number | null;
}

export interface Song {
  readonly id: string;
  readonly lrclibId: number | null;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly durationMs: number | null;
  readonly language: string | null;
  readonly syncLevel: SyncLevel;
  /** lrclib, lrcmux:deezer, lrcmux:kugou… */
  readonly lyricsSource: string;
  readonly lines: readonly LyricLine[];
  readonly coverUrl: string | null;
  readonly videoId: string | null;
  readonly videoCandidates: readonly VideoCandidate[];
}

export interface SongSearchResult {
  readonly lrclibId: number;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly durationMs: number | null;
  readonly sync: SyncLevel;
}

/** Lo que el usuario ajustó en una canción (tabla user_songs). */
export interface SongPreferences {
  /** Positivo = la letra se retrasa (aparece más tarde); negativo = se adelanta. */
  readonly offsetMs: number;
  /** Video elegido a mano (null = el primero de los candidatos). */
  readonly videoId: string | null;
}

export interface RecentSong {
  readonly songId: string;
  readonly lrclibId: number | null;
  readonly title: string;
  readonly artist: string;
  readonly coverUrl: string | null;
  readonly syncLevel: SyncLevel;
  readonly lastPlayedAt: string;
}

export const OFFSET_LIMIT_MS = 30_000;

export const SYNC_LABELS: Record<SyncLevel, string> = {
  word: 'Palabra por palabra',
  line: 'Palabras estimadas',
  none: 'Sin sincronizar',
};

export const SYNC_HINTS: Record<SyncLevel, string> = {
  word: 'Cada palabra tiene su propio tiempo.',
  line: 'La fuente solo marca cuándo empieza cada línea: las palabras se reparten según sus sílabas.',
  none: 'Esta letra no trae tiempos: se muestra completa para leerla mientras escuchas.',
};

/** Nombre legible de la fuente de la letra. */
export function sourceLabel(source: string): string {
  const provider = source.startsWith('lrcmux:') ? source.slice('lrcmux:'.length) : source;
  const names: Record<string, string> = {
    lrclib: 'LRCLIB',
    deezer: 'Deezer',
    kugou: 'KuGou',
    ytmusic: 'YouTube Music',
  };
  const name = names[provider] ?? provider;
  return source.startsWith('lrcmux:') ? `${name} vía LRCMux` : name;
}

/** «3:07» a partir de milisegundos. */
export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '';
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** «+1,25 s», «−0,5 s» o «0 s». */
export function formatOffset(ms: number): string {
  if (ms === 0) return '0 s';
  const seconds = Math.abs(ms) / 1000;
  const text = seconds.toLocaleString('es', { maximumFractionDigits: 2 });
  return `${ms > 0 ? '+' : '−'}${text} s`;
}

/** Id de un video a partir de un enlace de YouTube (watch, youtu.be, shorts, embed) o del id. */
export function parseYoutubeId(input: string): string | null {
  const text = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  let url: URL;
  try {
    url = new URL(text.startsWith('http') ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id =
      url.searchParams.get('v') ??
      url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] ??
      null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
