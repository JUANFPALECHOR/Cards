import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { Burst, ParticleField, Point } from './particles';

export const CONFETTI = ['#ffd23f', '#ff5fa2', '#4cc9f0', '#7ae582', '#b388ff', '#ff8a3d'];

export function prefersCalm(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Capa de efectos sobre un escenario (que debe tener `position: relative`). Solo gasta cuadros
 * mientras haya algo que dibujar. Las posiciones son píxeles dentro de la capa.
 */
@Component({
  selector: 'app-game-fx',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 20;
      pointer-events: none;
    }
    canvas {
      width: 100%;
      height: 100%;
    }
  `,
  template: `<canvas #canvas></canvas>`,
})
export class GameFx {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly field = new ParticleField(Math.random, prefersCalm());
  private frame = 0;
  private last = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  /** Punto de un elemento dentro de la capa; `x`/`y` van de 0 a 1 (0.5 = centro). */
  pointOf(element: Element, x = 0.5, y = 0.5): Point {
    const box = element.getBoundingClientRect();
    const base = this.host.getBoundingClientRect();
    return { x: box.left - base.left + box.width * x, y: box.top - base.top + box.height * y };
  }

  burst(at: Point, burst: Burst): void {
    this.field.burst(at, burst);
    this.wake();
  }

  ring(at: Point, color: string, radius?: number): void {
    this.field.ring(at, color, radius);
    this.wake();
  }

  beam(from: Point, to: Point, color: string, width?: number): void {
    this.field.beam(from, to, color, width);
    this.wake();
  }

  comet(from: Point, to: Point, color: string, hit: () => void): void {
    this.field.comet(from, to, color, hit);
    this.wake();
  }

  text(at: Point, text: string, color = '#ffe45c', size?: number): void {
    this.field.text(at, text, color, size);
    this.wake();
  }

  confetti(count?: number): void {
    this.field.confetti(this.host.clientWidth, CONFETTI, count);
    this.wake();
  }

  /** Explosión completa: chispas, estrellas y onda. */
  boom(at: Point, colors: readonly string[], power = 1): void {
    this.field.burst(at, { colors, count: 20 * power, speed: 380 * power });
    this.field.burst(at, { colors: ['#fff', colors[0]], count: 8 * power, shape: 'star', size: 9 });
    this.field.ring(at, colors[0], 90 * power);
    this.wake();
  }

  private wake(): void {
    if (this.frame || !this.field.active) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.field.font = getComputedStyle(this.host).fontFamily;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(this.host.clientWidth * scale);
    const height = Math.round(this.host.clientHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.field.advance(Math.min(0.05, Math.max(0, now - this.last) / 1000));
    this.last = now;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.field.draw(ctx);
    this.frame = this.field.active ? requestAnimationFrame((next) => this.tick(next)) : 0;
  }
}

/** Sacude el escenario tras un golpe. */
export function shake(element: Element | undefined, strength = 8): void {
  if (!element?.animate || prefersCalm()) return;
  const steps = [0, -1, 0.8, -0.6, 0.4, -0.2, 0];
  element.animate(
    steps.map((step, i) => ({
      transform: `translate(${step * strength}px, ${(i % 2 ? 1 : -1) * step * strength * 0.5}px)`,
    })),
    { duration: 320, easing: 'ease-out' },
  );
}
