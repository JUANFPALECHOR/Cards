import { seededRandom } from '../../../shared/utils/random';
import {
  HANGMAN_LIVES,
  guessLetter,
  hangmanPoints,
  isHangmanWord,
  maskWord,
  roundStatus,
  startRound,
} from './hangman';
import { canPlayTrueFalse, nextTfQuestion, tfMultiplier } from './true-false';
import { matchesTranslation, rainPoints, rainSpeed, spawnInterval } from './word-rain';

describe('ahorcado', () => {
  it('muestra espacios y guiones desde el inicio y revela todas las apariciones', () => {
    let round = startRound('check-in desk');
    expect(maskWord(round).join('')).not.toContain('c');
    expect(maskWord(round)[5]).toBe('-');
    expect(maskWord(round)[8]).toBe(' ');

    round = guessLetter(round, 'C');
    expect(maskWord(round).filter((char) => char === 'c')).toHaveLength(2);
    expect(round.misses).toBe(0);
  });

  it('cuenta fallos sin repetir letras y gana o pierde', () => {
    let round = startRound('go');
    round = guessLetter(round, 'x');
    round = guessLetter(round, 'x');
    expect(round.misses).toBe(1);
    round = guessLetter(guessLetter(round, 'g'), 'o');
    expect(roundStatus(round)).toBe('won');

    let lost = startRound('go');
    for (const letter of 'abcdef') lost = guessLetter(lost, letter);
    expect(lost.misses).toBe(HANGMAN_LIVES);
    expect(roundStatus(lost)).toBe('lost');
  });

  it('puntúa más con menos fallos y filtra palabras jugables', () => {
    expect(hangmanPoints(0)).toBeGreaterThan(hangmanPoints(3));
    expect(isHangmanWord('go')).toBe(false);
    expect(isHangmanWord('luggage')).toBe(true);
  });
});

describe('lluvia de palabras', () => {
  it('acepta cualquier alternativa sin importar tildes ni mayúsculas', () => {
    expect(matchesTranslation('Equipaje', 'equipaje / maleta')).toBe(true);
    expect(matchesTranslation('maleta', 'equipaje / maleta')).toBe(true);
    expect(matchesTranslation('aduana', 'aduana')).toBe(true);
    expect(matchesTranslation('reservacion', 'reservación')).toBe(true);
    expect(matchesTranslation('', 'equipaje')).toBe(false);
    expect(matchesTranslation('equipa', 'equipaje')).toBe(false);
  });

  it('acelera con el tiempo, con topes', () => {
    expect(rainSpeed(60)).toBeGreaterThan(rainSpeed(0));
    expect(rainSpeed(10_000)).toBe(0.2);
    expect(spawnInterval(10_000)).toBe(1300);
    expect(rainPoints(0)).toBe(20);
    expect(rainPoints(1)).toBe(10);
  });
});

describe('verdadero o falso', () => {
  const words = [
    { id: '1', term: 'luggage', translation: 'equipaje' },
    { id: '2', term: 'delay', translation: 'retraso' },
    { id: '3', term: 'customs', translation: 'aduana' },
  ];

  it('las falsas muestran la traducción de otra palabra', () => {
    const random = seededRandom(3);
    for (let i = 0; i < 30; i++) {
      const question = nextTfQuestion(words, null, random);
      if (question.isTrue) expect(question.shown).toBe(question.word.translation);
      else expect(question.shown).not.toBe(question.word.translation);
    }
  });

  it('no repite la palabra anterior y necesita dos traducciones distintas', () => {
    const random = seededRandom(7);
    for (let i = 0; i < 20; i++) {
      expect(nextTfQuestion(words, words[0], random).word.id).not.toBe('1');
    }
    expect(canPlayTrueFalse([words[0], { ...words[1], translation: 'Equipaje' }])).toBe(false);
    expect(canPlayTrueFalse(words)).toBe(true);
  });

  it('multiplica los puntos con la racha', () => {
    expect([0, 2, 3, 6, 20].map(tfMultiplier)).toEqual([1, 1, 2, 3, 3]);
  });
});
