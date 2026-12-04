import { Story, blanksOf, segmentsOf, starsFor, storyPoints, usedWords } from './story';

const WORDS = [
  { itemId: '1', term: 'luggage', translation: 'equipaje' },
  { itemId: '2', term: 'delay', translation: 'retraso' },
  { itemId: '3', term: 'gate', translation: 'puerta' },
];

const STORY: Story = {
  title: 'T',
  titleEs: 'T',
  paragraphs: [
    { en: 'My {{Luggage}} waited. Another {{delay}}!', es: '' },
    { en: 'The {{luggage}} ran to {{unknown}}.', es: '' },
  ],
  questions: [],
};

describe('historia', () => {
  it('separa el texto y reconoce las palabras sin importar mayúsculas', () => {
    expect(segmentsOf(STORY.paragraphs[0].en, WORDS)).toEqual([
      { kind: 'text', text: 'My ' },
      { kind: 'word', text: 'Luggage', word: WORDS[0] },
      { kind: 'text', text: ' waited. Another ' },
      { kind: 'word', text: 'delay', word: WORDS[1] },
      { kind: 'text', text: '!' },
    ]);
    // Forma conjugada marcada por la función: {{texto|palabra}}.
    expect(segmentsOf('Two {{delays|delay}} later', WORDS)[1]).toEqual({
      kind: 'word',
      text: 'delays',
      word: WORDS[1],
    });
    // Una marca que no es palabra elegida queda como texto normal.
    expect(segmentsOf('to {{unknown}}.', WORDS)[1]).toEqual({ kind: 'text', text: 'unknown' });
  });

  it('un hueco por palabra, en su primera aparición', () => {
    const blanks = blanksOf(STORY, WORDS);
    expect(
      blanks.map((blank) => [blank.paragraph, blank.segment, blank.word.term, blank.text]),
    ).toEqual([
      [0, 1, 'luggage', 'Luggage'],
      [0, 3, 'delay', 'delay'],
    ]);
    expect(usedWords(STORY, WORDS).map((word) => word.itemId)).toEqual(['1', '2']);
  });

  it('estrellas y puntos', () => {
    expect(starsFor(5, 5, 3, 3)).toBe(3);
    expect(starsFor(3, 5, 2, 3)).toBe(2);
    expect(starsFor(1, 5, 0, 3)).toBe(1);
    expect(starsFor(0, 0, 0, 0)).toBe(3);
    expect(storyPoints(4, 5, 2, 3)).toBe(400 + 40 + 300 + 50);
  });
});
