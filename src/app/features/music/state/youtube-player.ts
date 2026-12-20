import { Injectable } from '@angular/core';

/**
 * Adaptador mínimo de la YouTube IFrame Player API (sin dependencias ni tipos externos).
 * https://developers.google.com/youtube/iframe_api_reference
 */

export const enum YtState {
  Unstarted = -1,
  Ended = 0,
  Playing = 1,
  Paused = 2,
  Buffering = 3,
  Cued = 5,
}

/** Errores del reproductor: 2 id inválido, 5 HTML5, 100 no existe, 101/150 no se deja insertar. */
export type YtErrorCode = 2 | 5 | 100 | 101 | 150;

export interface YtPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): YtState;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
  loadVideoById(id: string, startSeconds?: number): void;
  cueVideoById(id: string, startSeconds?: number): void;
  destroy(): void;
}

interface YtNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string;
      videoId?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YtPlayer }) => void;
        onStateChange?: (event: { data: YtState; target: YtPlayer }) => void;
        onError?: (event: { data: YtErrorCode; target: YtPlayer }) => void;
        onPlaybackRateChange?: (event: { data: number }) => void;
      };
    },
  ) => YtPlayer;
}

declare global {
  interface Window {
    YT?: YtNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const SCRIPT_URL = 'https://www.youtube.com/iframe_api';
const LOAD_TIMEOUT_MS = 15_000;

export interface PlayerCallbacks {
  readonly onReady: (player: YtPlayer) => void;
  readonly onState: (state: YtState) => void;
  readonly onError: (code: YtErrorCode) => void;
  readonly onRate: (rate: number) => void;
}

/** Carga el script de YouTube una sola vez por pestaña y crea reproductores. */
@Injectable({ providedIn: 'root' })
export class YoutubePlayerFactory {
  private api: Promise<YtNamespace> | null = null;

  private load(): Promise<YtNamespace> {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    this.api ??= new Promise<YtNamespace>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.api = null;
        reject(new Error('youtube-timeout'));
      }, LOAD_TIMEOUT_MS);
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        clearTimeout(timer);
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error('youtube-unavailable'));
      };
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.onerror = () => {
        clearTimeout(timer);
        this.api = null;
        script.remove();
        reject(new Error('youtube-blocked'));
      };
      document.head.appendChild(script);
    });
    return this.api;
  }

  /** Crea un reproductor dentro de `element` (lo reemplaza por el iframe). */
  async create(
    element: HTMLElement,
    videoId: string,
    callbacks: PlayerCallbacks,
  ): Promise<YtPlayer> {
    const YT = await this.load();
    return new YT.Player(element, {
      host: 'https://www.youtube-nocookie.com',
      videoId,
      width: '100%',
      height: '100%',
      playerVars: {
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        // Los subtítulos de YouTube se ocultan: la letra está al lado.
        cc_load_policy: 0,
        iv_load_policy: 3,
        origin: window.location.origin,
      },
      events: {
        onReady: (event) => callbacks.onReady(event.target),
        onStateChange: (event) => callbacks.onState(event.data),
        onError: (event) => callbacks.onError(event.data),
        onPlaybackRateChange: (event) => callbacks.onRate(event.data),
      },
    });
  }
}
