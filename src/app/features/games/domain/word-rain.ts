import { looseAnswerKey, splitAlternatives } from '../../quizzes/domain/answer-checker';

/**
 * Lluvia de palabras: caen palabras en inglés y hay que escribir su traducción antes de que
 * toquen el suelo. Se aceptan las alternativas («a / b») y se ignoran tildes y mayúsculas.
 */
export const RAIN_LIVES = 3;

/** ¿Lo escrito es una traducción válida? */
export function matchesTranslation(input: string, translation: string): boolean {
  const key = looseAnswerKey(input);
  if (!key) return false;
  return splitAlternatives(translation).some((option) => looseAnswerKey(option) === key);
}

/** Velocidad de caída (fracción de la altura por segundo): sube poco a poco. */
export function rainSpeed(elapsedSeconds: number): number {
  return Math.min(0.2, 0.06 + elapsedSeconds * 0.0015);
}

/** Milisegundos entre palabras nuevas: cada vez más seguidas. */
export function spawnInterval(elapsedSeconds: number): number {
  return Math.max(1300, 3000 - elapsedSeconds * 22);
}

/** Puntos por atrapar una palabra: más cuanto antes (progress = 0 arriba, 1 en el suelo). */
export function rainPoints(progress: number): number {
  return 10 + Math.round((1 - Math.min(1, Math.max(0, progress))) * 10);
}
