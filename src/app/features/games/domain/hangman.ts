import { stripAccents } from '../../../shared/utils/text';

/**
 * Ahorcado: adivina la palabra en inglés letra a letra viendo su traducción.
 * Solo se adivinan letras a–z; espacios, guiones, apóstrofos y números se muestran desde el inicio.
 */
export const HANGMAN_LIVES = 6;
export const HANGMAN_ROUNDS = 10;

export type RoundStatus = 'playing' | 'won' | 'lost';

export interface HangmanRound {
  readonly target: string;
  readonly guessed: ReadonlySet<string>;
  readonly misses: number;
}

/** Letra base (sin tildes, minúscula) o null si no se adivina. */
export function letterKey(char: string): string | null {
  const key = stripAccents(char.toLowerCase());
  return /^[a-z]$/.test(key) ? key : null;
}

export function startRound(target: string): HangmanRound {
  return { target, guessed: new Set(), misses: 0 };
}

/** Cada carácter: visible tal cual o null si falta adivinarlo. */
export function maskWord(round: HangmanRound): (string | null)[] {
  return [...round.target].map((char) => {
    const key = letterKey(char);
    return key === null || round.guessed.has(key) ? char : null;
  });
}

export function guessLetter(round: HangmanRound, letter: string): HangmanRound {
  const key = letterKey(letter);
  if (!key || round.guessed.has(key) || roundStatus(round) !== 'playing') return round;
  const hit = [...round.target].some((char) => letterKey(char) === key);
  return {
    ...round,
    guessed: new Set([...round.guessed, key]),
    misses: hit ? round.misses : round.misses + 1,
  };
}

export function roundStatus(round: HangmanRound): RoundStatus {
  if (round.misses >= HANGMAN_LIVES) return 'lost';
  return maskWord(round).every((char) => char !== null) ? 'won' : 'playing';
}

/** Aciertos con menos fallos valen más. */
export function hangmanPoints(misses: number): number {
  return 10 + (HANGMAN_LIVES - misses) * 5;
}

/** Palabras jugables: con al menos 3 letras adivinables y no demasiado largas. */
export function isHangmanWord(term: string): boolean {
  const letters = [...term].filter((char) => letterKey(char) !== null).length;
  return letters >= 3 && term.length <= 24;
}
