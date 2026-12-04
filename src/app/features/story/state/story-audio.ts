import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { ToastService } from '../../../core/feedback/toast.service';
import { AppError, toAppError } from '../../../core/supabase/app-error';
import {
  AudioSource,
  PronunciationRepository,
} from '../../pronunciation/data/pronunciation.repository';
import {
  AUDIO_ELEMENT_FACTORY,
  PronunciationPlayer,
} from '../../pronunciation/state/pronunciation-player';

type Source = AudioSource & { readonly parts: number };

export interface StoryPlayback {
  readonly paragraph: number;
  readonly phase: 'loading' | 'playing';
}

const EXPIRY_MARGIN_MS = 60_000;

/**
 * Lee un párrafo con la voz de ElevenLabs (la misma de las palabras). El párrafo llega en frases:
 * se reproducen seguidas y la siguiente se pide mientras suena la actual. Cada frase se genera
 * una sola vez; después se reutiliza el archivo guardado. Una instancia por pantalla de lectura.
 */
@Injectable()
export class StoryAudio {
  private readonly repository = inject(PronunciationRepository);
  private readonly toasts = inject(ToastService);
  private readonly words = inject(PronunciationPlayer);
  private readonly createAudio = inject(AUDIO_ELEMENT_FACTORY);

  private readonly current = signal<StoryPlayback | null>(null);
  readonly state = this.current.asReadonly();

  private audio: HTMLAudioElement | null = null;
  private readonly sources = new Map<string, Source>();
  private token = 0;
  private finishPart: (() => void) | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Lee el párrafo; si ya suena (o carga), lo detiene. */
  async toggle(storyId: string, paragraph: number): Promise<void> {
    if (this.current()?.paragraph === paragraph) {
      this.stop();
      return;
    }
    this.stop();
    this.words.stop();
    const token = ++this.token;
    this.current.set({ paragraph, phase: 'loading' });
    const audio = this.element();

    let next: Promise<Source> | null = this.source(storyId, paragraph, 0);
    for (let part = 0; next; part++) {
      let source: Source;
      try {
        source = await next;
      } catch (error) {
        if (token === this.token) {
          this.current.set(null);
          this.toasts.error(toAppError(error).message);
        }
        return;
      }
      if (token !== this.token) return;
      // Se pide la siguiente frase mientras suena esta (sin huecos entre frases).
      next = part + 1 < source.parts ? this.source(storyId, paragraph, part + 1) : null;
      next?.catch(() => undefined);

      audio.src = source.url;
      const ended = new Promise<void>((resolve) => (this.finishPart = resolve));
      try {
        await audio.play();
      } catch (error) {
        if (token !== this.token) return;
        this.current.set(null);
        const name = (error as { name?: string } | null)?.name;
        if (name === 'NotAllowedError') {
          this.toasts.info('El audio está listo. Toca «Escuchar» de nuevo.');
        } else if (name !== 'AbortError') {
          this.toasts.error(new AppError('audio-unavailable').message);
        }
        return;
      }
      if (token !== this.token) return;
      this.current.set({ paragraph, phase: 'playing' });
      await ended;
      if (token !== this.token) return;
    }
    this.current.set(null);
  }

  stop(): void {
    this.token++;
    this.audio?.pause();
    this.finishPart?.();
    this.finishPart = null;
    this.current.set(null);
  }

  private source(storyId: string, paragraph: number, part: number): Promise<Source> {
    const key = `${storyId}:${paragraph}:${part}`;
    const cached = this.sources.get(key);
    if (cached && cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return Promise.resolve(cached);
    return this.repository.getStoryAudio(storyId, paragraph, part).then((source) => {
      this.sources.set(key, source);
      return source;
    });
  }

  private element(): HTMLAudioElement {
    if (!this.audio) {
      const audio = this.createAudio();
      audio.preload = 'auto';
      audio.addEventListener('ended', () => {
        this.finishPart?.();
        this.finishPart = null;
      });
      this.audio = audio;
    }
    return this.audio;
  }
}
