/**
 * Ánimo del gato según el momento. Cada uno se traduce a las entradas del archivo de Rive en
 * `cat-mascot.ts`; `happy` y `angry` son reacciones que terminan solas y vuelven al reposo.
 */
export const CAT_MOODS = [
  'idle',
  'talking',
  'happy',
  'angry',
  'proud',
  'singing',
  'sleeping',
] as const;

export type CatMood = (typeof CAT_MOODS)[number];

/** Ánimo para un resultado. Nunca regaña: con pocos aciertos se queda tranquilo. */
export function moodForPercent(percent: number): CatMood {
  if (percent === 100) return 'proud';
  return percent >= 50 ? 'happy' : 'idle';
}
