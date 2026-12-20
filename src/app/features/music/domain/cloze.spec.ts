import { describe, expect, it } from 'vitest';
import {
  BlankState,
  checkTyped,
  cleanTerm,
  correctLetters,
  normalizeWord,
  planBlanks,
  pointsFor,
  revealPrefix,
  splitToken,
  starsFor,
  summarize,
} from './cloze';
import { buildTimeline } from './timeline';

// Letra inventada para las pruebas.
const LINES = [
  { start: 0, end: 3000, text: 'Paper boats are sailing tonight', words: null },
  { start: 3000, end: 6000, text: '', words: null },
  { start: 6000, end: 9000, text: "Don't you leave the harbour lights", words: null },
  { start: 9000, end: 12000, text: 'Every river finds the ocean', words: null },
  { start: 12000, end: 15000, text: 'And I keep on rowing slowly', words: null },
];
const timeline = buildTimeline(LINES, 'line');

describe('splitToken y normalizeWord', () => {
  it('separa los signos de alrededor', () => {
    expect(splitToken('"Hello, ')).toEqual({ lead: '"', core: 'Hello', trail: ', ' });
    expect(splitToken("don't ")).toEqual({ lead: '', core: "don't", trail: ' ' });
    expect(splitToken('... ').core).toBe('');
  });

  it('normaliza acentos, apóstrofos y mayúsculas', () => {
    expect(normalizeWord('Don’t')).toBe('dont');
    expect(normalizeWord('Café')).toBe('cafe');
  });
});

describe('planBlanks', () => {
  it('reparte los huecos según el nivel y evita palabras comunes en los primeros', () => {
    const words = timeline.reduce((sum, line) => sum + line.words.length, 0);
    const beginner = planBlanks(timeline, 1, { seed: 7 });
    const expert = planBlanks(timeline, 4, { seed: 7 });
    expect(expert).toHaveLength(words);
    expect(beginner.length).toBeGreaterThanOrEqual(1);
    expect(beginner.length).toBeLessThanOrEqual(Math.ceil(words * 0.1));
    expect(beginner.every((blank) => !['the', 'and', 'you', 'are'].includes(blank.expected))).toBe(
      true,
    );
  });

  it('prefiere las palabras que el usuario ya guardó', () => {
    const blanks = planBlanks(timeline, 2, { seed: 3, known: new Set(['ocean', 'harbour']) });
    const expected = blanks.map((blank) => blank.expected);
    expect(expected).toContain('ocean');
    expect(expected).toContain('harbour');
  });

  it('es estable con la misma semilla', () => {
    const first = planBlanks(timeline, 3, { seed: 42 }).map((blank) => blank.key);
    const second = planBlanks(timeline, 3, { seed: 42 }).map((blank) => blank.key);
    expect(first).toEqual(second);
  });

  it('nunca oculta pausas instrumentales', () => {
    expect(planBlanks(timeline, 4).some((blank) => blank.line === 1)).toBe(false);
  });
});

describe('respuestas', () => {
  const blank = {
    key: '2:0',
    line: 2,
    word: 0,
    answer: "Don't",
    expected: 'dont',
  };

  it('acepta la palabra con o sin apóstrofo y avisa si va bien', () => {
    expect(checkTyped("don't", blank)).toBe('correct');
    expect(checkTyped('DONT', blank)).toBe('correct');
    expect(checkTyped('do', blank)).toBe('partial');
    expect(checkTyped('dx', blank)).toBe('wrong');
    expect(checkTyped('', blank)).toBe('empty');
    expect(correctLetters('dox', blank)).toBe(2);
  });

  it('revela letras respetando el apóstrofo', () => {
    expect(revealPrefix(blank, 1)).toBe('D');
    expect(revealPrefix(blank, 4)).toBe("Don't");
  });

  it('calcula puntos y estrellas', () => {
    const states = new Map<string, BlankState>([
      ['a', { status: 'correct', typed: '', hints: 0 }],
      ['b', { status: 'hinted', typed: '', hints: 2 }],
      ['c', { status: 'missed', typed: '', hints: 0 }],
    ]);
    expect(pointsFor(states.get('b')!)).toBe(4);
    const summary = summarize(
      ['a', 'b', 'c'].map((key) => ({ key, line: 0, word: 0, answer: key, expected: key })),
      states,
    );
    expect(summary).toMatchObject({ correct: 1, hinted: 1, missed: 1, points: 14, maxPoints: 30 });
    expect(starsFor(27, 30)).toBe(3);
    expect(starsFor(14, 30)).toBe(0);
  });
});

describe('cleanTerm', () => {
  it('quita signos y pasa a minúscula salvo «I»', () => {
    expect(cleanTerm(['"Harbour ', 'Lights, '])).toBe('harbour lights');
    expect(cleanTerm(["I'm "])).toBe("I'm");
    expect(cleanTerm(['Don’t '])).toBe("don't");
  });
});
