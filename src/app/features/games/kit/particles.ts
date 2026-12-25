import { RandomSource } from '../../../shared/utils/random';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Burst {
  readonly colors: readonly string[];
  readonly count?: number;
  /** Velocidad máxima, en píxeles por segundo. */
  readonly speed?: number;
  readonly size?: number;
  readonly gravity?: number;
  readonly life?: number;
  readonly shape?: 'dot' | 'star' | 'paper';
  /** Dirección central (radianes) y apertura; sin ellas sale en todas direcciones. */
  readonly angle?: number;
  readonly spread?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  turn: number;
  age: number;
  readonly life: number;
  readonly size: number;
  readonly gravity: number;
  readonly color: string;
  readonly shape: 'dot' | 'star' | 'paper';
}

/** Algo que dura un tiempo y se dibuja según su avance (0–1). */
interface Effect {
  age: number;
  readonly life: number;
  readonly draw: (ctx: CanvasRenderingContext2D, progress: number) => void;
  readonly done?: () => void;
}

/** Tope para que una racha de explosiones no trabe un celular. */
const MAX_PARTICLES = 420;

/**
 * Efectos de los juegos: chispas, confeti, ondas, rayos, proyectiles y números que flotan.
 * No sabe de Angular: recibe el tiempo que pasó y se dibuja en un lienzo.
 */
export class ParticleField {
  /** Letra de los textos que flotan. */
  font = 'system-ui, sans-serif';
  private particles: Particle[] = [];
  private effects: Effect[] = [];

  /** `calm`: movimiento reducido. Solo quedan los números y los avisos de llegada. */
  constructor(
    private readonly random: RandomSource = Math.random,
    private readonly calm = false,
  ) {}

  get active(): boolean {
    return this.particles.length > 0 || this.effects.length > 0;
  }

  get count(): number {
    return this.particles.length;
  }

  clear(): void {
    this.particles = [];
    this.effects = [];
  }

  burst(at: Point, burst: Burst): void {
    if (this.calm) return;
    const { colors, count = 22, speed = 340, size = 7, gravity = 620, life = 0.8 } = burst;
    const { shape = 'dot', angle = 0, spread = Math.PI * 2 } = burst;
    const room = Math.max(0, MAX_PARTICLES - this.particles.length);
    for (let i = 0; i < Math.min(count, room); i++) {
      const direction = angle + (this.random() - 0.5) * spread;
      const velocity = speed * (0.35 + 0.65 * this.random());
      this.particles.push({
        x: at.x,
        y: at.y,
        vx: Math.cos(direction) * velocity,
        vy: Math.sin(direction) * velocity,
        turn: this.random() * Math.PI * 2,
        spin: (this.random() - 0.5) * 14,
        age: 0,
        life: life * (0.6 + 0.4 * this.random()),
        size: size * (0.5 + 0.8 * this.random()),
        gravity,
        color: colors[Math.floor(this.random() * colors.length)],
        shape,
      });
    }
  }

  /** Confeti que cae desde arriba, a lo ancho. */
  confetti(width: number, colors: readonly string[], count = 120): void {
    if (this.calm) return;
    for (let i = 0; i < count; i++) {
      this.burst(
        { x: this.random() * width, y: -20 - this.random() * 160 },
        {
          colors,
          count: 1,
          speed: 130,
          size: 11,
          gravity: 190,
          life: 3.4,
          shape: 'paper',
          angle: Math.PI / 2,
          spread: 1.4,
        },
      );
    }
  }

  /** Onda expansiva. */
  ring(at: Point, color: string, radius = 90): void {
    if (this.calm) return;
    this.effects.push({
      age: 0,
      life: 0.45,
      draw: (ctx, t) => {
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = color;
        ctx.lineWidth = 9 * (1 - t) + 1;
        ctx.beginPath();
        ctx.arc(at.x, at.y, radius * (1 - (1 - t) ** 3), 0, Math.PI * 2);
        ctx.stroke();
      },
    });
  }

  /** Rayo entre dos puntos. */
  beam(from: Point, to: Point, color: string, width = 9): void {
    if (this.calm) return;
    this.effects.push({
      age: 0,
      life: 0.24,
      draw: (ctx, t) => {
        ctx.globalAlpha = 1 - t * t;
        ctx.lineCap = 'round';
        for (const [stroke, scale] of [
          [color, 2.4],
          ['#fff', 0.8],
        ] as const) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = width * scale * (1 - t * 0.7);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
          ctx.globalAlpha = 1 - t;
        }
      },
    });
  }

  /** Proyectil en arco con estela; `hit` se llama al llegar, también con movimiento reducido. */
  comet(from: Point, to: Point, color: string, hit: () => void, life = 0.36): void {
    if (this.calm) {
      this.effects.push({ age: 0, life: 0.01, draw: () => undefined, done: hit });
      return;
    }
    const lift = Math.min(160, Math.hypot(to.x - from.x, to.y - from.y) * 0.35);
    const at = (t: number): Point => ({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t - lift * 4 * t * (1 - t),
    });
    this.effects.push({
      age: 0,
      life,
      done: hit,
      draw: (ctx, t) => {
        ctx.fillStyle = color;
        for (let i = 9; i >= 0; i--) {
          const point = at(Math.max(0, t - i * 0.035));
          ctx.globalAlpha = i === 0 ? 1 : 0.42 * (1 - i / 10);
          ctx.beginPath();
          ctx.arc(point.x, point.y, 15 * (1 - i / 13), 0, Math.PI * 2);
          ctx.fill();
        }
        const head = at(t);
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 7, 0, Math.PI * 2);
        ctx.fill();
      },
    });
  }

  /** Texto que salta y se desvanece hacia arriba («+20»). */
  text(at: Point, text: string, color: string, size = 30): void {
    this.effects.push({
      age: 0,
      life: 1,
      draw: (ctx, t) => {
        const pop = this.calm
          ? 1
          : t < 0.16
            ? 0.5 + (t / 0.16) * 0.75
            : 1.25 - Math.min(0.25, t - 0.16);
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.4);
        ctx.translate(at.x, at.y - (this.calm ? 0 : 74 * (1 - (1 - t) ** 2)));
        ctx.scale(pop, pop);
        ctx.font = `700 ${size}px ${this.font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = size * 0.24;
        ctx.strokeStyle = 'rgb(15 8 40 / 0.85)';
        ctx.strokeText(text, 0, 0);
        ctx.fillStyle = color;
        ctx.fillText(text, 0, 0);
      },
    });
  }

  advance(seconds: number): void {
    for (const particle of this.particles) {
      particle.age += seconds;
      particle.vy += particle.gravity * seconds;
      const drag = particle.shape === 'paper' ? 0.985 : 0.99;
      particle.vx *= drag;
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      particle.turn += particle.spin * seconds;
    }
    this.particles = this.particles.filter((particle) => particle.age < particle.life);

    const finished: Effect[] = [];
    for (const effect of this.effects) {
      effect.age += seconds;
      if (effect.age >= effect.life) finished.push(effect);
    }
    if (finished.length === 0) return;
    // Primero se retiran: `done` puede agregar efectos nuevos.
    this.effects = this.effects.filter((effect) => effect.age < effect.life);
    for (const effect of finished) effect.done?.();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const particle of this.particles) {
      const left = 1 - particle.age / particle.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, left * 2);
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.turn);
      ctx.fillStyle = particle.color;
      const size =
        particle.shape === 'paper' ? particle.size : particle.size * (0.35 + 0.65 * left);
      if (particle.shape === 'paper') {
        ctx.scale(1, Math.cos(particle.age * 9 + particle.spin));
        ctx.fillRect(-size / 2, -size / 3, size, size * 0.66);
      } else if (particle.shape === 'star') {
        star(ctx, size * 1.5);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const effect of this.effects) {
      ctx.save();
      effect.draw(ctx, Math.min(1, effect.age / effect.life));
      ctx.restore();
    }
  }
}

function star(ctx: CanvasRenderingContext2D, radius: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.36;
    const angle = (i * Math.PI) / 4;
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.fill();
}
