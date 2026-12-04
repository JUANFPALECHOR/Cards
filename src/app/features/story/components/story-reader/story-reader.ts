import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { PronunciationPlayer } from '../../../pronunciation/state/pronunciation-player';
import { StoryAudio } from '../../state/story-audio';
import { GenreInfo, Story, StoryWord, segmentsOf, spanishSegments } from '../../domain/story';

/**
 * Lectura de la historia como una novela visual: los párrafos aparecen uno a uno, tus palabras
 * brillan y al tocarlas ves su significado. Cada párrafo se puede escuchar o ver en español.
 */
@Component({
  selector: 'app-story-reader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  providers: [StoryAudio],
  templateUrl: './story-reader.html',
  styleUrl: './story-reader.scss',
  host: { '[style.--a]': 'genre().colors[0]', '[style.--b]': 'genre().colors[1]' },
})
export class StoryReader {
  /** Id de la historia guardada (el audio se pide por historia, nunca con texto libre). */
  readonly storyId = input.required<string>();
  readonly story = input.required<Story>();
  readonly words = input.required<readonly StoryWord[]>();
  readonly genre = input.required<GenreInfo>();
  readonly finished = output<void>();

  protected readonly audio = inject(StoryAudio);
  private readonly words$ = inject(PronunciationPlayer);
  protected readonly shown = signal(1);
  protected readonly translated = signal<ReadonlySet<number>>(new Set());
  /** Palabra tocada: «párrafo-trozo». */
  protected readonly active = signal<string | null>(null);
  /** Palabra tocada: se ilumina también su equivalente en la traducción. */
  protected readonly activeItem = signal<string | null>(null);

  protected readonly paragraphs = computed(() =>
    this.story().paragraphs.map((paragraph) => ({
      ...paragraph,
      segments: segmentsOf(paragraph.en, this.words()),
      esSegments: spanishSegments(paragraph.es, this.words()),
    })),
  );
  protected readonly done = computed(() => this.shown() >= this.paragraphs().length);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.words$.stop());
  }

  protected next(): void {
    this.shown.update((value) => Math.min(value + 1, this.paragraphs().length));
  }

  protected showAll(): void {
    this.shown.set(this.paragraphs().length);
  }

  protected toggleTranslation(index: number): void {
    const next = new Set(this.translated());
    if (next.has(index)) next.delete(index);
    else next.add(index);
    this.translated.set(next);
  }

  protected tapWord(key: string, itemId: string, term: string): void {
    const open = this.active() === key;
    this.active.set(open ? null : key);
    this.activeItem.set(open ? null : itemId);
    // Misma voz de ElevenLabs y mismo audio guardado que en las flashcards.
    if (!open) {
      this.audio.stop();
      void this.words$.toggle(itemId, term, 1);
    }
  }

  protected listen(paragraph: number): void {
    void this.audio.toggle(this.storyId(), paragraph);
  }
}
