import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChildren,
} from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Board } from '../../domain/match-game';

export type Side = 'term' | 'translation';
export type Selection = Partial<Record<Side, number>>;

/** Tablero de dos columnas (inglés · español) pensado para pantallas táctiles. */
@Component({
  selector: 'app-match-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  styleUrl: './match-board.scss',
  template: `
    <div class="board">
      <div class="column" role="group" aria-label="Inglés">
        @for (tile of board().terms; track tile.key; let i = $index) {
          <button
            #term
            type="button"
            class="tile"
            [style.--i]="i"
            lang="en"
            [class.is-selected]="selected().term === i"
            [class.is-done]="tile.done"
            [class.is-long]="tile.pair.term.length > 24"
            [disabled]="tile.done"
            [class.is-wrong]="wrong()?.term === i"
            [attr.aria-pressed]="selected().term === i"
            (click)="picked.emit({ side: 'term', index: i })"
          >
            <span class="label">{{ tile.pair.term }}</span>
            @if (tile.done) {
              <app-icon class="done" name="check" [size]="20" />
              <span class="sr-only">resuelta</span>
            }
          </button>
        }
      </div>
      <div class="column" role="group" aria-label="Español">
        @for (tile of board().translations; track tile.key; let i = $index) {
          <button
            #translation
            type="button"
            class="tile is-translation"
            [style.--i]="i"
            lang="es"
            [class.is-selected]="selected().translation === i"
            [class.is-done]="tile.done"
            [class.is-long]="tile.pair.translation.length > 24"
            [disabled]="tile.done"
            [class.is-wrong]="wrong()?.translation === i"
            [attr.aria-pressed]="selected().translation === i"
            (click)="picked.emit({ side: 'translation', index: i })"
          >
            <span class="label">{{ tile.pair.translation }}</span>
            @if (tile.done) {
              <app-icon class="done" name="check" [size]="20" />
              <span class="sr-only">resuelta</span>
            }
          </button>
        }
      </div>
    </div>
  `,
})
export class MatchBoard {
  readonly board = input.required<Board>();
  readonly selected = input<Selection>({});
  readonly wrong = input<Selection | null>(null);
  readonly picked = output<{ side: Side; index: number }>();

  private readonly terms = viewChildren<ElementRef<HTMLElement>>('term');
  private readonly translations = viewChildren<ElementRef<HTMLElement>>('translation');

  /** Las dos fichas de una pareja, para que los efectos salgan de ellas. */
  tileElements(term: number, translation: number): readonly HTMLElement[] {
    return [this.terms()[term], this.translations()[translation]]
      .filter((tile) => tile !== undefined)
      .map((tile) => tile.nativeElement);
  }
}
