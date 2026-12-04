import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { QueueEntry } from '../../../spaced-repetition/data/learning.repository';

/** later = izquierda · now = derecha · known = arriba. */
export type SwipeChoice = 'later' | 'now' | 'known';

/** Distancia (px) a partir de la cual soltar la tarjeta cuenta como decisión. */
const THRESHOLD = 110;
const FLY_MS = 280;

/**
 * Tarjeta de la Bandeja que se arrastra con el dedo o el ratón: derecha «Aprender ya», izquierda
 * «Más tarde» y arriba «Ya la sé». Tocarla muestra el significado.
 */
@Component({
  selector: 'app-inbox-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './inbox-card.html',
  styleUrl: './inbox-card.scss',
  host: { '[class.is-interactive]': 'interactive()' },
})
export class InboxCard {
  readonly entry = input.required<QueueEntry>();
  /** Solo la tarjeta de arriba responde; las de detrás son decorado. */
  readonly interactive = input(true, { transform: booleanAttribute });
  readonly revealed = model(false);
  readonly chosen = output<SwipeChoice>();

  protected readonly dx = signal(0);
  protected readonly dy = signal(0);
  protected readonly dragging = signal(false);
  protected readonly flying = signal<SwipeChoice | null>(null);

  /** Decisión que se tomaría si se soltara ahora (para iluminar la etiqueta). */
  protected readonly hint = computed((): SwipeChoice | null => {
    const fly = this.flying();
    if (fly) return fly;
    return choiceFor(this.dx(), this.dy(), 0.45);
  });
  protected readonly strength = computed(() => {
    if (this.flying()) return 1;
    const distance = Math.max(Math.abs(this.dx()), -this.dy());
    return Math.min(1, distance / THRESHOLD);
  });
  protected readonly transform = computed(() => {
    const fly = this.flying();
    if (fly === 'now') return 'translate(140%, 0) rotate(24deg)';
    if (fly === 'later') return 'translate(-140%, 0) rotate(-24deg)';
    if (fly === 'known') return 'translate(0, -130%) scale(0.9)';
    const dx = this.dx();
    const dy = Math.min(0, this.dy());
    return `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
  });

  private startX = 0;
  private startY = 0;
  private moved = false;
  private pointerId: number | null = null;

  /** Lanza la tarjeta (botones y teclado) y avisa al terminar la animación. */
  fling(choice: SwipeChoice): void {
    if (this.flying()) return;
    this.flying.set(choice);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => this.chosen.emit(choice), reduce ? 0 : FLY_MS);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (!this.interactive() || this.flying() || event.button !== 0) return;
    this.pointerId = event.pointerId;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.moved = false;
    this.dragging.set(true);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    if (Math.abs(dx) + Math.abs(dy) > 6) this.moved = true;
    this.dx.set(dx);
    this.dy.set(dy);
  }

  protected onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.dragging.set(false);
    const choice = choiceFor(this.dx(), this.dy(), 1);
    if (choice) {
      this.fling(choice);
      return;
    }
    if (!this.moved) this.revealed.update((value) => !value);
    this.dx.set(0);
    this.dy.set(0);
  }

  protected onKeyToggle(event: Event): void {
    event.preventDefault();
    this.revealed.update((value) => !value);
  }
}

function choiceFor(dx: number, dy: number, ratio: number): SwipeChoice | null {
  const limit = THRESHOLD * ratio;
  if (-dy > limit && -dy > Math.abs(dx)) return 'known';
  if (dx > limit) return 'now';
  if (dx < -limit) return 'later';
  return null;
}
