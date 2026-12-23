import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { CatMascot } from '../../../../shared/ui/molecules/cat-mascot/cat-mascot';
import { GenreInfo, StoryWord } from '../../domain/story';

const MESSAGES = [
  'Afilando el lápiz…',
  'Inventando al protagonista…',
  'Escondiendo tus palabras en la trama…',
  'Agregando un poco de drama…',
  'Pensando un final que no veas venir…',
  'Revisando la ortografía (en inglés, claro)…',
  'Preparando el reto final…',
];

/** Pantalla de espera mientras la IA escribe: tus palabras aparecen junto al gato. */
@Component({
  selector: 'app-story-writing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CatMascot],
  templateUrl: './story-writing.html',
  styleUrl: './story-writing.scss',
  host: { '[style.--a]': 'genre().colors[0]', '[style.--b]': 'genre().colors[1]' },
})
export class StoryWriting {
  readonly genre = input.required<GenreInfo>();
  readonly words = input.required<readonly StoryWord[]>();

  private readonly tick = signal(0);
  protected readonly message = computed(() => MESSAGES[this.tick() % MESSAGES.length]);

  constructor() {
    const timer = setInterval(() => this.tick.update((value) => value + 1), 2200);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
