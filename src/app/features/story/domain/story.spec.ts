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

describe('traducción marcada', () => {
  it('reconoce el equivalente en español por la palabra en inglés', () => {
    const words = [{ itemId: '1', term: 'luggage', translation: 'equipaje' }];
    expect(segmentsOf('Mi {{equipaje|luggage}} habló.', words)).toEqual([
      { kind: 'text', text: 'Mi ' },
      { kind: 'word', text: 'equipaje', word: words[0] },
      { kind: 'text', text: ' habló.' },
    ]);
    // Historias antiguas sin marcas: texto normal.
    expect(segmentsOf('Mi equipaje habló.', words)).toEqual([
      { kind: 'text', text: 'Mi equipaje habló.' },
    ]);
  });
});

describe('traducción al español', () => {
  it('muestra tus palabras en español aunque la IA las dejara en inglés', async () => {
    const { spanishSegments } = await import('./story');
    const words = [
      { itemId: '1', term: 'luggage', translation: 'equipaje / maletas' },
      { itemId: '2', term: 'delay', translation: 'retraso' },
    ];
    const text = (segments: { text: string }[]) => segments.map((s) => s.text).join('');
    // Sin marcas y en inglés (historias antiguas).
    const old = spanishSegments('Mi luggage habló tras dos delays.', words);
    expect(text(old)).toBe('Mi equipaje habló tras dos retraso.');
    expect(old.filter((s) => s.kind === 'word')).toHaveLength(2);
    // Marcada pero en inglés.
    expect(text(spanishSegments('Mi {{luggage|luggage}} habló.', words))).toBe(
      'Mi equipaje habló.',
    );
    // Bien traducida: se respeta la forma de la IA.
    expect(text(spanishSegments('Mis {{maletas|luggage}} hablaron.', words))).toBe(
      'Mis maletas hablaron.',
    );
  });
});
