/**
 * Ánimo del gato según el momento; `cat-mascot.ts` lo traduce a movimientos de la marioneta.
 * `talking`, `singing` y `sleeping` duran mientras se mantengan; los demás son reacciones que
 * terminan solas y vuelven al reposo (`proud` se repite cada tanto).
 */
export const CAT_MOODS = [
  'idle',
  'talking',
  'singing',
  'sleeping',
  /** Acertó. */
  'happy',
  /** Acertó, pero le costó. */
  'relieved',
  /** Falló: el enojo es con la palabra. */
  'angry',
  /** Racha o resultado perfecto. */
  'proud',
  /** Pidió una pista. */
  'idea',
  /** Lleva rato sin responder. */
  'waiting',
  /** En los juegos: dispara, golpea, recibe un golpe o está en peligro. */
  'laser',
  'attack',
  'hurt',
  'scared',
] as const;

export type CatMood = (typeof CAT_MOODS)[number];

/** Ánimo para un resultado. Nunca regaña: con pocos aciertos se queda tranquilo. */
export function moodForPercent(percent: number): CatMood {
  if (percent === 100) return 'proud';
  return percent >= 50 ? 'happy' : 'idle';
}
