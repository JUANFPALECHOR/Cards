import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  booleanAttribute,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CatMood } from './cat-mood';
import { CAT_STAGE, CatStage } from './cat-stage';

/** Cada cuánto vuelve a celebrar mientras está orgulloso. */
export const CHEER_EVERY_MS = 5200;

/**
 * Mascota: una marioneta dibujada en un lienzo (carpeta `puppet`) que respira, habla, celebra, se
 * enoja y duerme. Si la tocan, reacciona.
 * Decorativa: queda fuera del árbol de accesibilidad y nunca es la única señal de un estado; si no
 * se puede cargar, no se ve nada y la pantalla funciona igual.
 */
@Component({
  selector: 'app-cat-mascot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[attr.data-mood]': 'mood()',
    '[attr.data-framed]': 'framed() ? "" : null',
    '[class.is-ready]': 'stage() !== null',
  },
  styleUrl: './cat-mascot.scss',
  template: `
    <canvas #canvas></canvas>
    <span class="touch" (click)="poke()"></span>
  `,
})
export class CatMascot {
  readonly mood = input<CatMood>('idle');
  /** Al cambiar, repite la reacción aunque el ánimo sea el mismo (p. ej. la tarjeta siguiente). */
  readonly turn = input<unknown>(null);
  /** Sobre un círculo de color que recorta el borde inferior del dibujo. */
  readonly framed = input(false, { transform: booleanAttribute });
  /** Apertura de la boca (0–100) según el audio que suena; `null` si no se conoce. */
  readonly voice = input<(() => number | null) | null>(null);

  /** Lo tocaron. */
  readonly poked = output<void>();

  protected readonly stage = signal<CatStage | null>(null);
  private readonly createStage = inject(CAT_STAGE);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private destroyed = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.stage()?.dispose();
    });

    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      const canvas = this.canvas().nativeElement;
      let started = false;
      // El dibujo se descarga solo cuando el gato llega a verse, y se detiene si sale de la pantalla.
      const visible = new IntersectionObserver((entries) => {
        const isVisible = entries[entries.length - 1].isIntersecting;
        this.stage()?.setVisible(isVisible);
        if (started || !isVisible) return;
        started = true;
        void this.start(canvas, destroyRef);
      });
      visible.observe(canvas);
      destroyRef.onDestroy(() => visible.disconnect());
    });

    effect((onCleanup) => {
      const stage = this.stage();
      const mood = this.mood();
      this.turn();
      if (!stage) return;

      const speaking = mood === 'talking' || mood === 'singing';
      stage.setActivity(speaking || mood === 'sleeping' ? mood : 'idle');
      if (!speaking && mood !== 'idle' && mood !== 'sleeping') stage.react(mood);
      if (mood === 'proud') {
        const timer = setInterval(() => stage.react('proud'), CHEER_EVERY_MS);
        onCleanup(() => clearInterval(timer));
      }
      if (speaking) onCleanup(this.moveMouth(stage));
    });
  }

  protected poke(): void {
    const stage = this.stage();
    if (!stage) return;
    stage.react('poke');
    this.poked.emit();
  }

  private async start(canvas: HTMLCanvasElement, destroyRef: DestroyRef): Promise<void> {
    let stage: CatStage;
    try {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stage = await this.createStage(canvas, { still, framed: this.framed() });
    } catch {
      return;
    }
    if (this.destroyed) {
      stage.dispose();
      return;
    }
    const resize = new ResizeObserver(() => stage.resize());
    resize.observe(canvas);
    destroyRef.onDestroy(() => resize.disconnect());
    this.stage.set(stage);
  }

  /** Mueve la boca cuadro a cuadro con el audio o, si no se conoce, con un ritmo inventado. */
  private moveMouth(stage: CatStage): () => void {
    const voice = this.voice();
    let frame = 0;
    const move = (now: number) => {
      stage.setMouth(voice?.() ?? babble(now));
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => {
      cancelAnimationFrame(frame);
      stage.setMouth(0);
    };
  }
}

/** Apertura irregular de la boca en el instante `ms`, para hablar sin conocer el audio. */
export function babble(ms: number): number {
  const wave = Math.sin(ms / 62) * 45 + Math.sin(ms / 143) * 30 + Math.sin(ms / 390) * 20 + 40;
  return Math.min(100, Math.max(0, wave));
}
