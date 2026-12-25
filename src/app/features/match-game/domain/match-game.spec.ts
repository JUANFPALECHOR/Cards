import { seededRandom } from '../../../shared/utils/random';
import {
  BOARD_SIZE,
  MatchPair,
  PairDeck,
  checkpointFor,
  damageFor,
  isBoardCleared,
  lockPair,
  playablePairs,
  pointsFor,
  waveSizes,
} from './match-game';

const pairs = (count: number): MatchPair[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `${i}`,
    term: `term ${i}`,
    translation: `tr ${i}`,
  }));

describe('match-game', () => {
  it('los checkpoints piden 10, 20, 30 parejas con menos tiempo por pareja', () => {
    const [one, two, three] = [1, 2, 3].map((level) => checkpointFor(level));
    expect([one.target, two.target, three.target]).toEqual([10, 20, 30]);
    expect(one.seconds / one.target).toBeGreaterThan(two.seconds / two.target);
    expect(two.seconds / two.target).toBeGreaterThan(three.seconds / three.target);
    expect(checkpointFor(20).seconds / checkpointFor(20).target).toBe(4);
    expect(checkpointFor(3, 12).target).toBe(12);
  });

  it('los aciertos seguidos suman más, con un tope', () => {
    expect([1, 2, 6, 20].map(pointsFor)).toEqual([10, 12, 20, 20]);
  });

  it('descarta términos o traducciones repetidos (sin importar tildes ni mayúsculas)', () => {
    const result = playablePairs([
      { id: 'a', term: 'big', translation: 'grande' },
      { id: 'b', term: 'large', translation: 'Grande' },
      { id: 'c', term: 'Big', translation: 'enorme' },
      { id: 'd', term: 'run', translation: 'correr' },
    ]);
    expect(result.map((pair) => pair.id)).toEqual(['a', 'd']);
  });

  it('reparte tandas parejas que suman el total', () => {
    expect([4, 10, 11, 12, 6].map(waveSizes)).toEqual([[4], [5, 5], [4, 4, 3], [4, 4, 4], [3, 3]]);
  });

  it('reparte parejas distintas sin dejar ninguna en su misma fila', () => {
    const board = new PairDeck(pairs(10), seededRandom(3)).deal(BOARD_SIZE);
    expect(new Set(board.terms.map((tile) => tile.pair.id)).size).toBe(BOARD_SIZE);
    board.terms.forEach((tile, i) => expect(board.translations[i].pair.id).not.toBe(tile.pair.id));
  });

  it('al acertar solo se bloquean esos dos huecos: no entra ninguna pareja nueva', () => {
    const board = new PairDeck(pairs(10), seededRandom(7)).deal(BOARD_SIZE);
    const id = board.terms[0].pair.id;
    const other = board.translations.findIndex((tile) => tile.pair.id === id);
    const locked = lockPair(board, 0, other);
    expect(locked.terms.map((tile) => tile.key)).toEqual(board.terms.map((tile) => tile.key));
    expect(locked.terms.filter((tile) => tile.done)).toHaveLength(1);
    expect(locked.translations[other].done).toBe(true);
    expect(isBoardCleared(locked)).toBe(false);
  });

  it('dentro de un duelo no repite palabras, tampoco si el vocabulario es justo', () => {
    const deck = new PairDeck(pairs(11), seededRandom(2));
    for (let duel = 0; duel < 5; duel++) {
      deck.begin();
      const ids = waveSizes(11).flatMap((size) => deck.deal(size).terms.map((t) => t.pair.id));
      expect(new Set(ids).size).toBe(11);
    }
  });
});

describe('damageFor', () => {
  it('cada quinto acierto seguido pega doble', () => {
    expect([0, 1, 4, 5, 6, 10].map(damageFor)).toEqual([1, 1, 1, 2, 1, 2]);
  });
});
