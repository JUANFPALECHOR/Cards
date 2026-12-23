import { Injectable, InjectionToken, inject } from '@angular/core';
import { RandomSource } from '../../../utils/random';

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

export const CAT_RANDOM = new InjectionToken<RandomSource>('CAT_RANDOM', {
  providedIn: 'root',
  factory: () => Math.random,
});

/** Elige frases al azar sin repetir la anterior, en toda la app. */
@Injectable({ providedIn: 'root' })
export class CatLines {
  private readonly random = inject(CAT_RANDOM);
  private readonly last = new Map<CatLine, string>();

  pick(kind: CatLine): string {
    const pool = CAT_LINES[kind].filter((line) => line !== this.last.get(kind));
    const line = pool[Math.floor(this.random() * pool.length)];
    this.last.set(kind, line);
    return line;
  }
}
