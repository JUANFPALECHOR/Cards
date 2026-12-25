import { RandomSource } from '../../../shared/utils/random';
import { looseAnswerKey, splitAlternatives } from '../../quizzes/domain/answer-checker';

/**
 * Lluvia de palabras: caen palabras en inglés y hay que escribir su traducción antes de que
 * toquen el suelo. Se aceptan las alternativas («a / b») y se ignoran tildes y mayúsculas.
 */
export const RAIN_LIVES = 3;

/** Palabras que no dicen nada por sí solas: no sirven como palabra clave. */
const FILLER = new Set(
  (
    'algo alguien alguna alguno algunas algunos ante antes aquel aquella como con cosa cosas cual ' +
    'cuando cuyo desde donde durante ella ellas ellos entre esas esos esta estan estar este estos ' +
    'forma gran hace hacer hacia hasta mucha muchas mucho muchos otra otras otro otros para pero ' +
    'persona personas poder porque puede pueden que quien sea ser sirve sobre solo suele tambien ' +
    'tener tiene tipo toda todas todo todos una unas unos usa'
  ).split(' '),
);
const ARTICLE = /^(el|la|los|las|un|una|unos|unas) (?=.)/;
/** Desde estas palabras, un significado cuenta como largo. */
const LONG_MEANING = 3;

/** Significados sueltos: separados por «/», «;», comas, paréntesis u «o». */
export function meanings(translation: string): string[] {
  return translation
    .split(/[/;,()[\]|\n]|\s+[ou]\s+/i)
    .map((part) => part.trim())
    .filter((part) => looseAnswerKey(part).length > 0);
}

/** Lo mínimo que se puede escribir para cada significado (en clave sin tildes ni mayúsculas). */
function acceptedAnswers(translation: string): Set<string> {
  const answers = new Set([looseAnswerKey(translation)]);
  for (const option of splitAlternatives(translation)) answers.add(looseAnswerKey(option));
  for (const meaning of meanings(translation)) {
    const key = looseAnswerKey(meaning);
    answers.add(key);
    answers.add(key.replace(ARTICLE, ''));
    const words = key.split(' ').map(looseAnswerKey);
    if (words.length < LONG_MEANING) continue;
    for (const word of words) if (word.length >= 4 && !FILLER.has(word)) answers.add(word);
  }
  answers.delete('');
  return answers;
}

/**
 * ¿Lo escrito es una traducción válida? Vale cualquiera de los significados y, si uno es largo
 * («grupo de personas que tocan música»), basta con una de sus palabras clave: contra el reloj nadie
 * alcanza a escribir una definición. En los exámenes la respuesta sigue siendo exacta.
 */
export function matchesTranslation(input: string, translation: string): boolean {
  const key = looseAnswerKey(input);
  return key.length > 0 && acceptedAnswers(translation).has(key);
}

/** El significado más corto, para mostrarlo cuando la palabra se escapa. */
export function shortMeaning(translation: string): string {
  const options = meanings(translation);
  return options.reduce(
    (best, next) => (next.length < best.length ? next : best),
    options[0] ?? translation,
  );
}

/** Velocidad de caída (fracción de la altura por segundo): de unos 25 s a 12 s, muy de a poco. */
export function rainSpeed(elapsedSeconds: number): number {
  return Math.min(0.085, 0.04 + elapsedSeconds * 0.0003);
}

/** Una respuesta larga da más tiempo: hasta 40 % más lenta. */
export function typingFactor(translation: string): number {
  const shortest = Math.min(...[...acceptedAnswers(translation)].map((answer) => answer.length));
  return Math.max(0.6, Math.min(1, 1 - (shortest - 7) * 0.05));
}

/** Milisegundos entre palabras nuevas: cada vez más seguidas. */
export function spawnInterval(elapsedSeconds: number): number {
  return Math.max(2600, 5000 - elapsedSeconds * 16);
}

/** Con el cielo vacío no hay que esperar tanto: la siguiente llega casi enseguida. */
export const EMPTY_SKY_MS = 900;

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
