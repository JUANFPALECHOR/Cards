import { RandomSource } from '../../../shared/utils/random';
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

/** Con el cielo vacío no hay que esperar tanto: la siguiente llega casi enseguida. */
export const EMPTY_SKY_MS = 450;

/** Puntos por atrapar una palabra: más cuanto antes (progress = 0 arriba, 1 en el suelo). */
export function rainPoints(progress: number): number {
  return 10 + Math.round((1 - Math.min(1, Math.max(0, progress))) * 10);
}

/** Lo que cae: una palabra normal o una que además trae un poder. */
export type DropKind = 'word' | 'freeze' | 'bomb' | 'heart';

/** Una de cada tantas palabras trae un poder. */
export const POWER_EVERY = 6;
export const FREEZE_SECONDS = 5;
/** Con el hielo activo todo cae a esta fracción de la velocidad. */
export const FREEZE_FACTOR = 0.2;
export const WORDS_PER_LEVEL = 8;

/** Qué trae la palabra número `spawned` (desde 1). El corazón solo sale si falta una vida. */
export function dropKind(
  spawned: number,
  lives: number,
  random: RandomSource = Math.random,
): DropKind {
  if (spawned % POWER_EVERY !== 0) return 'word';
  const options: DropKind[] = ['freeze', 'bomb'];
  if (lives < RAIN_LIVES) options.push('heart', 'heart');
  return options[Math.floor(random() * options.length)];
}

export function rainLevel(caught: number): number {
  return 1 + Math.floor(caught / WORDS_PER_LEVEL);
}

/** Multiplicador por palabras seguidas sin perder ninguna: x1, x2 desde 5, x3 desde 10. */
export function rainMultiplier(combo: number): number {
  return Math.min(3, 1 + Math.floor(combo / 5));
}
