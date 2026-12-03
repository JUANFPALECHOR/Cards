import { hintsFor, letterHint, mainAnswer, maskTerm } from './hints';

describe('hints', () => {
  it('usa la primera alternativa de la respuesta', () => {
    expect(mainAnswer('equipaje / maleta')).toBe('equipaje');
    expect(mainAnswer('reservar; apartar')).toBe('reservar');
  });

  it('muestra las primeras letras de cada palabra', () => {
    expect(letterHint('pase de abordar', 1)).toBe('p___ d_ a______');
    expect(letterHint('check-in', 2)).toBe('ch___-in');
    expect(letterHint("don't", 1)).toBe("d__'t");
  });

  it('oculta el término y sus formas simples en la frase', () => {
    expect(maskTerm('We booked a room. Book it now.', 'book')).toBe('We ____ a room. ____ it now.');
    expect(maskTerm('Show your boarding pass.', 'boarding pass')).toBe('Show your ____.');
  });

  it('EN→ES: letras de la traducción y la frase tal cual; ES→EN: frase con la palabra oculta', () => {
    const card = { term: 'luggage', translation: 'equipaje', example: 'I lost my luggage.' };
    expect(hintsFor(card, 'en_es').map((hint) => hint.text)).toEqual([
      'e_______',
      'I lost my luggage.',
      'equi____',
    ]);
    expect(hintsFor(card, 'es_en').map((hint) => hint.text)).toEqual([
      'l______',
      'I lost my ____.',
      'lugg___',
    ]);
  });

  it('sin ejemplo ni palabras largas solo hay una pista', () => {
    expect(hintsFor({ term: 'go', translation: 'ir', example: null }, 'en_es')).toHaveLength(1);
  });
});
