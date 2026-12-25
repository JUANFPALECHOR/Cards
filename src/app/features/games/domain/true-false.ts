import { RandomSource } from '../../../shared/utils/random';
import { looseAnswerKey } from '../../quizzes/domain/answer-checker';
import { GameWord } from './game-word';

/** Verdadero o falso: ¿esta traducción es la correcta? 60 segundos para responder todas las posibles. */
export const TF_SECONDS = 60;

export interface TfQuestion {
  readonly word: GameWord;
  /** Traducción que se muestra (la real o la de otra palabra). */
  readonly shown: string;
  readonly isTrue: boolean;
}

/** Hacen falta al menos dos traducciones distintas para poder mostrar una falsa. */
export function canPlayTrueFalse(words: readonly GameWord[]): boolean {
  return new Set(words.map((word) => looseAnswerKey(word.translation))).size >= 2;
}

/** Pregunta nueva, mitad verdaderas y mitad falsas; evita repetir la palabra anterior. */
export function nextTfQuestion(
  words: readonly GameWord[],
  previous: GameWord | null,
  random: RandomSource = Math.random,
): TfQuestion {
  const pool = words.length > 1 ? words.filter((word) => word.id !== previous?.id) : words;
  const word = pool[Math.floor(random() * pool.length)];
  const decoys = words.filter(
    (other) => looseAnswerKey(other.translation) !== looseAnswerKey(word.translation),
  );
  if (decoys.length === 0 || random() < 0.5) {
    return { word, shown: word.translation, isTrue: true };
  }
  const decoy = decoys[Math.floor(random() * decoys.length)];
  return { word, shown: decoy.translation, isTrue: false };
}

/** Multiplicador por racha de aciertos: x1, x2 desde 3 seguidas, x3 desde 6. */
export function tfMultiplier(combo: number): number {
  return Math.min(3, 1 + Math.floor(combo / 3));
}

/** Cada tantos aciertos seguidos se gana tiempo. */
export const TF_BONUS_EVERY = 5;
export const TF_BONUS_SECONDS = 3;

/** Segundos que regala el acierto que deja la racha en `combo`. */
export function tfTimeBonus(combo: number): number {
  return combo > 0 && combo % TF_BONUS_EVERY === 0 ? TF_BONUS_SECONDS : 0;
}
