import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { PlaybackClock } from '../domain/playback-clock';
import { YoutubePlayerFactory, YtErrorCode, YtPlayer, YtState } from './youtube-player';

export type PlayerStatus = 'idle' | 'loading' | 'ready' | 'blocked';

/**
 * Reproductor de una página: crea el iframe de YouTube, lee su posición en cada fotograma y la
 * expone suavizada en `videoMs` (señal). Pausar, reanudar, adelantar o retroceder desde la app o
 * desde los controles de YouTube actualiza la posición igual: siempre se lee del reproductor.
 * Se provee en el componente que lo usa (una instancia por página).
 */
@Injectable()
export class MusicPlayer {
  private readonly factory = inject(YoutubePlayerFactory);
  private player: YtPlayer | null = null;
  private readonly clock = new PlaybackClock();
  private frame = 0;
  private destroyed = false;
  private pendingVideo: string | null = null;

  readonly status = signal<PlayerStatus>('idle');
  readonly playing = signal(false);
  readonly buffering = signal(false);
  readonly ended = signal(false);
  /** Posición del video en milisegundos (suavizada). */
  readonly videoMs = signal(0);
  readonly durationMs = signal<number | null>(null);
  readonly rate = signal(1);

  /** Error del video actual (p. ej. el dueño no permite insertarlo). */
  onError: (code: YtErrorCode) => void = () => undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.destroy());
  }

  async mount(element: HTMLElement, videoId: string): Promise<void> {
    this.status.set('loading');
    try {
      const player = await this.factory.create(element, videoId, {
        onReady: (ready) => {
          if (this.destroyed) {
            ready.destroy();
            return;
          }
          this.player = ready;
          this.status.set('ready');
          if (this.pendingVideo) {
            ready.cueVideoById(this.pendingVideo);
            this.pendingVideo = null;
          }
          this.tick();
        },
        onState: (state) => this.onState(state),
        onError: (code) => this.onError(code),
        onRate: (rate) => this.rate.set(rate),
      });
      if (this.destroyed) player.destroy();
    } catch {
      // Script bloqueado (extensiones, red) o YouTube caído.
      this.status.set('blocked');
    }
  }

  /** Cambia de video sin recrear el reproductor. */
  load(videoId: string, autoplay = false): void {
    this.ended.set(false);
    this.durationMs.set(null);
    this.clock.jump(0, performance.now());
    this.videoMs.set(0);
    if (!this.player) {
      this.pendingVideo = videoId;
      return;
    }
    if (autoplay) this.player.loadVideoById(videoId);
    else this.player.cueVideoById(videoId);
  }

  play(): void {
    this.player?.playVideo();
  }

  pause(): void {
    this.player?.pauseVideo();
  }

  toggle(): void {
    if (this.playing()) this.pause();
    else this.play();
  }

  /** Salta a una posición del video (ms). */
  seek(ms: number): void {
    if (!this.player) return;
    const duration = this.durationMs();
    const target = Math.max(0, duration ? Math.min(ms, duration - 500) : ms);
    this.player.seekTo(target / 1000, true);
    this.clock.jump(target, performance.now());
    this.videoMs.set(target);
  }

  seekBy(deltaMs: number): void {
    this.seek(this.videoMs() + deltaMs);
  }

  setRate(rate: number): void {
    this.player?.setPlaybackRate(rate);
    this.rate.set(rate);
  }

  private onState(state: YtState): void {
    this.playing.set(state === YtState.Playing);
    this.buffering.set(state === YtState.Buffering);
    this.ended.set(state === YtState.Ended);
    const duration = this.player?.getDuration() ?? 0;
    if (duration > 0) this.durationMs.set(Math.round(duration * 1000));
  }

  /** Bucle por fotograma: lee la posición del reproductor y actualiza la señal. */
  private tick = (): void => {
    if (this.destroyed || !this.player) return;
    const now = performance.now();
    const reported = (this.player.getCurrentTime?.() ?? 0) * 1000;
    const state = this.player.getPlayerState?.();
    this.clock.update(reported, now, state === YtState.Playing, this.rate());
    const time = Math.round(this.clock.time(now));
    if (Math.abs(time - this.videoMs()) >= 8) this.videoMs.set(time);
    this.frame = requestAnimationFrame(this.tick);
  };

  private destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    try {
      this.player?.destroy();
    } catch {
      // El iframe ya no existe.
    }
    this.player = null;
  }
}
