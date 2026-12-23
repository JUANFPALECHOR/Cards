import { TestBed } from '@angular/core/testing';
import { seededRandom } from '../../../utils/random';
import { CAT_LINES, CAT_RANDOM, CatLines } from './cat-lines';
import { moodForPercent } from './cat-mood';

describe('CatLines', () => {
  it('nunca repite la frase anterior y termina usando todas', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: CAT_RANDOM, useValue: seededRandom(7) }],
    });
    const cat = TestBed.inject(CatLines);
    const lines = Array.from({ length: 60 }, () => cat.pick('good'));
    expect(lines.some((line, i) => line === lines[i - 1])).toBe(false);
    expect(new Set(lines).size).toBe(CAT_LINES.good.length);
  });

  it('un mal resultado no recibe una cara de enojo', () => {
    expect([100, 80, 50, 20].map(moodForPercent)).toEqual(['proud', 'happy', 'happy', 'idle']);
  });
});
