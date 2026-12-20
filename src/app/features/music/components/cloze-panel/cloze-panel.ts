import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Blank, CLOZE_LEVELS, ClozeLevel, UNLOCK_STARS, levelInfo } from '../../domain/cloze';
import { ClozeRecord } from '../../data/music.repository';
import { ClozeGame } from '../../state/cloze-game';

/**
 * Panel de «Completa la letra»: elegir nivel, escribir las palabras que faltan y ver el resultado.
 * Los niveles se desbloquean al conseguir al menos una estrella en el anterior.
 */
@Component({
  selector: 'app-cloze-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Icon],
  templateUrl: './cloze-panel.html',
  styleUrl: './cloze-panel.scss',
})
export class ClozePanel {
  readonly game = input.required<ClozeGame>();
  readonly records = input<ReadonlyMap<ClozeLevel, ClozeRecord>>(new Map());
  /** Huecos que tendría cada nivel en esta canción. */
  readonly counts = input<readonly number[]>([]);
  /** La canción está pausada esperando la palabra. */
  readonly waiting = input(false);
  /** Mejoró el récord en la última partida. */
  readonly improved = input(false);
  /** Si no se pudieron leer los récords, todos los niveles quedan abiertos. */
  readonly unlockAll = input(false);

  readonly start = output<ClozeLevel>();
  readonly replayLine = output<void>();
  readonly exit = output<void>();
  readonly saveWord = output<Blank>();

  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected readonly levels = CLOZE_LEVELS;
  protected readonly stars = [1, 2, 3];
  protected readonly info = computed(() => levelInfo(this.game().level()));

  protected readonly nextLevel = computed<ClozeLevel | null>(() => {
    const level = this.game().level();
    if (level >= 4 || this.game().summary().stars < UNLOCK_STARS) return null;
    return (level + 1) as ClozeLevel;
  });

  constructor() {
    // El cuadro de texto siempre listo para escribir mientras se juega.
    effect(() => {
      const playing = this.game().phase() === 'playing';
      this.game().active();
      const field = this.field()?.nativeElement;
      if (playing && field && document.activeElement !== field)
        field.focus({ preventScroll: true });
    });
  }

  protected unlocked(level: ClozeLevel): boolean {
    if (level === 1 || this.unlockAll()) return true;
    const previous = this.records().get((level - 1) as ClozeLevel);
    return (previous?.bestStars ?? 0) >= UNLOCK_STARS;
  }

  protected onInput(event: Event): void {
    const field = event.target as HTMLInputElement;
    if (this.game().type(field.value)) field.value = '';
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.hint();
    }
  }

  protected hint(): void {
    this.game().hint();
    this.focus();
  }

  protected skip(): void {
    this.game().skip();
    this.focus();
  }

  private focus(): void {
    this.field()?.nativeElement.focus({ preventScroll: true });
  }
}
