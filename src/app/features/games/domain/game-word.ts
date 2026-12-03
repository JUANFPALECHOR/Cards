import { readPref, writePref } from '../../../shared/utils/local-prefs';

/** Palabra lista para los juegos. */
export interface GameWord {
  readonly id: string;
  readonly term: string;
  readonly translation: string;
}

export type GameId = 'hangman' | 'rain' | 'true-false';

/**
 * Récord por juego, guardado solo en este navegador (es un dato de diversión, no de progreso).
 * Devuelve el récord vigente y si la partida lo superó.
 */
export function recordBest(game: GameId, score: number): { best: number; isNew: boolean } {
  const previous = readBest(game);
  if (score > previous) {
    writePref(`game-best:${game}`, score);
    return { best: score, isNew: true };
  }
  return { best: previous, isNew: false };
}

export function readBest(game: GameId): number {
  const value = readPref<unknown>(`game-best:${game}`, 0);
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
