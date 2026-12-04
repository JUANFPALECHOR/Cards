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
import { canSpeak, speak, stopSpeaking } from '../../../../shared/utils/speech';
import { GenreInfo, Story, StoryWord, segmentsOf } from '../../domain/story';

/**
 * Lectura de la historia como una novela visual: los párrafos aparecen uno a uno, tus palabras
 * brillan y al tocarlas ves su significado. Cada párrafo se puede escuchar o ver en español.
 */
@Component({
  selector: 'app-story-reader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './story-reader.html',
  styleUrl: './story-reader.scss',
  host: { '[style.--a]': 'genre().colors[0]', '[style.--b]': 'genre().colors[1]' },
})
export class StoryReader {
  readonly story = input.required<Story>();
  readonly words = input.required<readonly StoryWord[]>();
  readonly genre = input.required<GenreInfo>();
  readonly finished = output<void>();

  protected readonly speech = canSpeak();
  protected readonly shown = signal(1);
  protected readonly translated = signal<ReadonlySet<number>>(new Set());
  /** Palabra tocada: «párrafo-trozo». */
  protected readonly active = signal<string | null>(null);

  protected readonly paragraphs = computed(() =>
    this.story().paragraphs.map((paragraph) => ({
      ...paragraph,
      segments: segmentsOf(paragraph.en, this.words()),
    })),
  );
  protected readonly done = computed(() => this.shown() >= this.paragraphs().length);

  constructor() {
    inject(DestroyRef).onDestroy(stopSpeaking);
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

  protected tapWord(key: string, term: string): void {
    const open = this.active() === key;
    this.active.set(open ? null : key);
    if (!open) speak(term);
  }

  protected listen(text: string): void {
    speak(text.replace(/\{\{|\}\}/g, ''), { rate: 0.9 });
  }
}
