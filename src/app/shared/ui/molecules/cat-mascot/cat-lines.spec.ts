import { TestBed } from '@angular/core/testing';
import { seededRandom } from '../../../utils/random';
import { CAT_LINES, CAT_RANDOM, CatLine, CatLines } from './cat-lines';
import { moodForPercent } from './cat-mood';

describe('CatLines', () => {
  let cat: CatLines;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: CAT_RANDOM, useValue: seededRandom(7) }],
    });
    cat = TestBed.inject(CatLines);
  });

  it('no repite ninguna de las últimas frases y termina usando todas', () => {
    for (const kind of Object.keys(CAT_LINES) as CatLine[]) {
      const said = Array.from({ length: 300 }, () => cat.pick(kind, { word: 'run', count: 3 }));
      expect(
        said.some((line, i) => i >= 2 && said.slice(i - 2, i).includes(line)),
        kind,
      ).toBe(false);
      expect(new Set(said).size, kind).toBe(CAT_LINES[kind].length);
    }
  });

  it('usa la palabra solo si la conoce y si cabe', () => {
    const without = Array.from({ length: 80 }, () => cat.pick('good'));
    const long = Array.from({ length: 80 }, () => cat.pick('good', { word: 'x'.repeat(60) }));
    expect([...without, ...long].some((line) => /[{}«]|xxx/.test(line))).toBe(false);
    const known = Array.from({ length: 80 }, () => cat.pick('good', { word: 'luggage' }));
    expect(known.some((line) => line.includes('«luggage»'))).toBe(true);
  });

  it('un mal resultado no recibe una cara de enojo', () => {
    expect([100, 80, 50, 20].map(moodForPercent)).toEqual(['proud', 'happy', 'happy', 'idle']);
  });
});
