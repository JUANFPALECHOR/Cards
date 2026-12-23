import { Injectable, InjectionToken, inject } from '@angular/core';
import { RandomSource } from '../../../utils/random';

/**
 * Catálogo del gato. Para agregar una variante: guarda la imagen (WebP cuadrado de 480 px, sin
 * fondo) en `public/images/cat/` y añade su nombre a la lista del momento en que debe salir.
 */
export const CAT_POSES = {
  idle: ['pensando-1', 'historia-2', 'reposo-1', 'reposo-2'],
  talking: ['musica-1', 'musica-2'],
  happy: ['feliz-1', 'feliz-2', 'feliz-3'],
  angry: ['fallo-1', 'fallo-2', 'fallo-3', 'fallo-4'],
  proud: ['racha-1', 'feliz-3'],
  singing: ['musica-1', 'musica-2'],
  reading: ['historia-1', 'historia-2'],
  sleeping: ['dormido-1'],
} as const satisfies Record<string, readonly string[]>;

export type CatMood = keyof typeof CAT_POSES;

/** Lo que dice el gato. Al fallar se enoja con la palabra, nunca con quien respondió. */
export const CAT_LINES = {
  question: [
    '¿Te acuerdas de esta?',
    'Esta te la sabes… creo.',
    'Piénsala bien.',
    'A ver, sorpréndeme.',
    'Sin afán, yo espero.',
  ],
  revealed: ['¿Cómo te fue?', 'Sé honesto, no le cuento a nadie.', '¿La tenías?'],
  good: ['¡Esa ya es tuya!', '¡Eso es!', '¡Qué nivel!', '¡De una!', 'Fácil, ¿no?'],
  hard: ['¡Bien! Cada vez cuesta menos.', 'Costó, pero salió.', '¡Ahí vas!'],
  again: [
    'Palabra terca. Ya le daremos otra vuelta.',
    'Esa palabra me cae mal.',
    '¿Quién inventó esa palabra?',
    'La próxima no se nos escapa.',
  ],
} as const satisfies Record<string, readonly string[]>;

export type CatLine = keyof typeof CAT_LINES;

/** Ánimo para un resultado. Nunca regaña: con pocos aciertos se queda pensando. */
export function moodForPercent(percent: number): CatMood {
  if (percent === 100) return 'proud';
  return percent >= 50 ? 'happy' : 'idle';
}

export const CAT_RANDOM = new InjectionToken<RandomSource>('CAT_RANDOM', {
  providedIn: 'root',
  factory: () => Math.random,
});

/** Elige poses y frases al azar sin repetir la anterior, en toda la app. */
@Injectable({ providedIn: 'root' })
export class CatPoses {
  private readonly random = inject(CAT_RANDOM);
  private readonly last = new Map<string, string>();
  private readonly upcoming = new Map<CatMood, string>();

  /** URL de una pose para ese ánimo. */
  pose(mood: CatMood): string {
    const name = this.upcoming.get(mood) ?? this.pick(mood, CAT_POSES[mood]);
    this.upcoming.delete(mood);
    this.last.set(mood, name);
    return urlOf(name);
  }

  line(kind: CatLine): string {
    const text = this.pick(`line:${kind}`, CAT_LINES[kind]);
    this.last.set(`line:${kind}`, text);
    return text;
  }

  /** Decide y descarga ya la próxima pose de cada ánimo, para que la reacción salga al instante. */
  prepare(moods: readonly CatMood[]): void {
    for (const mood of moods) {
      if (this.upcoming.has(mood)) continue;
      const name = this.pick(mood, CAT_POSES[mood]);
      this.upcoming.set(mood, name);
      new Image().src = urlOf(name);
    }
  }

  private pick(key: string, options: readonly string[]): string {
    const fresh = options.filter((option) => option !== this.last.get(key));
    const pool = fresh.length > 0 ? fresh : options;
    return pool[Math.floor(this.random() * pool.length)];
  }
}

function urlOf(name: string): string {
  return `/images/cat/${name}.webp`;
}
