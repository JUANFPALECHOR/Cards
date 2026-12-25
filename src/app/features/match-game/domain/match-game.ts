import { RandomSource, shuffle } from '../../../shared/utils/random';
import { toSearchKey } from '../../../shared/utils/text';

/**
 * Emparejar: un duelo contra un monstruo por checkpoint. Las parejas de cada duelo son finitas y
 * llegan por tandas: una pareja acertada deja su hueco bloqueado, y la tanda siguiente solo aparece,
 * completa, cuando se resuelve la anterior. Si los huecos se rellenaran uno a uno, la pareja nueva
 * se adivinaría por ser la única que cambió.
 */
export interface MatchPair {
  readonly id: string;
  readonly term: string;
  readonly translation: string;
}

export interface Checkpoint {
  readonly level: number;
  /** Vida del monstruo: golpes que hay que darle. */
  readonly target: number;
  readonly seconds: number;
}

export interface Tile {
  /** Único por aparición: permite animar la entrada de cada pareja nueva. */
  readonly key: number;
  readonly pair: MatchPair;
  /** Ya se emparejó: su hueco queda bloqueado. */
  readonly done: boolean;
}

export interface Board {
  readonly terms: readonly Tile[];
  readonly translations: readonly Tile[];
}

/** Parejas mínimas para poder jugar. */
export const MIN_PAIRS = 4;
/** Parejas de una tanda, como máximo. */
export const BOARD_SIZE = 5;
export const PAIRS_PER_CHECKPOINT = 10;
/** Penalización moderada por error. */
export const ERROR_PENALTY_SECONDS = 2;
export const ERROR_PENALTY_POINTS = 5;
export const POINTS_PER_PAIR = 10;
/** Puntos extra por cada segundo que sobra al superar un checkpoint. */
export const POINTS_PER_SECOND_LEFT = 2;

/**
 * 10 parejas en 65 s, 20 en 120 s, 30 en 165 s… (cada checkpoint deja menos tiempo por pareja).
 * Nunca pide más parejas de las que hay: dentro de un duelo no se repiten palabras.
 */
export function checkpointFor(level: number, available = Number.POSITIVE_INFINITY): Checkpoint {
  const target = Math.min(level * PAIRS_PER_CHECKPOINT, available);
  const secondsPerPair = Math.max(4, 6.5 - 0.5 * (level - 1));
  return { level, target, seconds: Math.round((target * secondsPerPair) / 5) * 5 };
}

/** Reparte las parejas en tandas parejas (11 → 4, 4, 3), para no terminar con una suelta. */
export function waveSizes(target: number): number[] {
  const waves = Math.ceil(target / BOARD_SIZE);
  return Array.from({ length: waves }, (_, i) => Math.floor((target + waves - 1 - i) / waves));
}

/** Bloquea los huecos de la pareja acertada. */
export function lockPair(board: Board, termIndex: number, translationIndex: number): Board {
  const lock = (tiles: readonly Tile[], index: number) =>
    tiles.map((tile, i) => (i === index ? { ...tile, done: true } : tile));
  return {
    terms: lock(board.terms, termIndex),
    translations: lock(board.translations, translationIndex),
  };
}

export function isBoardCleared(board: Board): boolean {
  return board.terms.every((tile) => tile.done);
}

/** Puntos de un acierto: 10, más 2 por cada acierto seguido (hasta +10). */
export function pointsFor(combo: number): number {
  return POINTS_PER_PAIR + Math.min(Math.max(combo - 1, 0), 5) * 2;
}

/** Cada quinto acierto seguido es un súper golpe, que vale por dos. */
export const SUPER_EVERY = 5;

export function damageFor(combo: number): number {
  return combo > 0 && combo % SUPER_EVERY === 0 ? 2 : 1;
}

/** Quita términos o traducciones repetidos, que harían ambiguo el emparejamiento. */
export function playablePairs(pairs: readonly MatchPair[]): MatchPair[] {
  const terms = new Set<string>();
  const translations = new Set<string>();
  return pairs.filter((pair) => {
    const term = toSearchKey(pair.term);
    const translation = toSearchKey(pair.translation);
    if (!term || !translation || terms.has(term) || translations.has(translation)) return false;
    terms.add(term);
    translations.add(translation);
    return true;
  });
}

/** Saca parejas en orden aleatorio, sin repetir hasta agotar el vocabulario. */
export class PairDeck {
  private pending: MatchPair[] = [];
  private readonly used = new Set<string>();
  private nextKey = 0;

  constructor(
    private readonly pairs: readonly MatchPair[],
    private readonly random: RandomSource = Math.random,
  ) {}

  /** Empieza un duelo: vuelven a valer las palabras de los anteriores. */
  begin(): void {
    this.used.clear();
  }

  /** Tanda nueva; ninguna traducción queda en la misma fila que su término. */
  deal(size: number): Board {
    const pairs = Array.from({ length: size }, () => this.draw());
    let order = shuffle(pairs, this.random);
    for (let tries = 0; tries < 20 && order.some((pair, i) => pair === pairs[i]); tries++) {
      order = shuffle(pairs, this.random);
    }
    return {
      terms: pairs.map((pair) => this.tile(pair)),
      translations: order.map((pair) => this.tile(pair)),
    };
  }

  private draw(): MatchPair {
    for (let round = 0; round < 2; round++) {
      const index = this.pending.findIndex((pair) => !this.used.has(pair.id));
      if (index >= 0) {
        const pair = this.pending.splice(index, 1)[0];
        this.used.add(pair.id);
        return pair;
      }
      this.pending.push(...shuffle(this.pairs, this.random));
    }
    throw new Error('No hay parejas suficientes para la tanda.');
  }

  private tile(pair: MatchPair): Tile {
    return { key: this.nextKey++, pair, done: false };
  }
}
