import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { LyricLine } from '../../domain/song';
import { TimedLine, currentLineIndex, wordProgress } from '../../domain/timeline';

/**
 * Letra estilo karaoke. Solo la línea actual se dibuja palabra por palabra (cada palabra se va
 * llenando de color mientras se canta); el resto son líneas pasadas o por venir.
 * Al tocar una línea se emite `pick` con su inicio (para saltar a ella o para calibrar).
 */
@Component({
  selector: 'app-lyrics-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './lyrics-view.html',
  styleUrl: './lyrics-view.scss',
  host: {
    '[class.is-calibrating]': 'calibrating()',
  },
})
export class LyricsView {
  /** Líneas con tiempos (vacío si la letra no está sincronizada). */
  readonly timeline = input.required<readonly TimedLine[]>();
  /** Letra sin tiempos (solo se usa si `timeline` está vacío). */
  readonly plain = input<readonly LyricLine[]>([]);
  /** Posición en la letra (ms), ya con el desfase aplicado. */
  readonly time = input.required<number>();
  readonly follow = input(true);
  readonly calibrating = input(false);
  /** Línea en bucle (índice) o null. */
  readonly loopLine = input<number | null>(null);

  readonly pick = output<TimedLine>();
  /** El usuario movió la letra a mano: dejar de seguirla. */
  readonly manualScroll = output<void>();

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  protected readonly current = computed(() => currentLineIndex(this.timeline(), this.time()));

  /** Avance de cada palabra de la línea actual (0–1). */
  protected readonly progress = computed(() => {
    const line = this.timeline()[this.current()];
    const time = this.time();
    return line ? line.words.map((word) => wordProgress(word, time)) : [];
  });

  /** Avance dentro de una pausa instrumental o antes de la primera línea (0–1). */
  protected readonly gapProgress = computed(() => {
    const timeline = this.timeline();
    const index = this.current();
    const line = timeline[index];
    const next = timeline[index + 1];
    const start = line ? line.start : 0;
    const end = next ? next.start : (line?.end ?? 0);
    if (end <= start) return 0;
    return Math.min(1, Math.max(0, (this.time() - start) / (end - start)));
  });

  /** Antes de la primera línea: cuenta atrás hacia la primera. */
  protected readonly intro = computed(() => this.current() === -1 && this.timeline().length > 0);

  constructor() {
    // Mantiene la línea actual en el centro mientras se sigue la letra.
    effect(() => {
      const index = this.current();
      const follow = this.follow();
      if (!follow) return;
      untracked(() => this.scrollTo(Math.max(0, index)));
    });
  }

  protected onUserScroll(): void {
    if (this.follow()) this.manualScroll.emit();
  }

  protected onKey(event: KeyboardEvent): void {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) {
      this.onUserScroll();
    }
  }

  private scrollTo(index: number): void {
    const scroller = this.scroller().nativeElement;
    const line = scroller.querySelector<HTMLElement>(`[data-line="${index}"]`);
    if (!line) return;
    const top = line.offsetTop - scroller.clientHeight * 0.38 + line.offsetHeight / 2;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
  }

  /** Vuelve a centrar la línea actual (al reactivar «Seguir la letra»). */
  recenter(): void {
    this.scrollTo(Math.max(0, this.current()));
  }
}
