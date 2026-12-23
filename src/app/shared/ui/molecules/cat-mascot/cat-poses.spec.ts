import { TestBed } from '@angular/core/testing';
import { seededRandom } from '../../../utils/random';
import { CAT_POSES, CAT_RANDOM, CatPoses, moodForPercent } from './cat-poses';

describe('CatPoses', () => {
  let poses: CatPoses;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: CAT_RANDOM, useValue: seededRandom(7) }],
    });
    poses = TestBed.inject(CatPoses);
  });

  it('nunca repite la pose ni la frase anterior y termina usando todas', () => {
    const seen = Array.from({ length: 60 }, () => poses.pose('angry'));
    const lines = Array.from({ length: 60 }, () => poses.line('good'));
    expect(seen.some((url, i) => url === seen[i - 1])).toBe(false);
    expect(lines.some((line, i) => line === lines[i - 1])).toBe(false);
    expect(new Set(seen).size).toBe(CAT_POSES.angry.length);
  });

  it('la pose preparada es la que sale después y tampoco repite', () => {
    let previous = poses.pose('happy');
    for (let i = 0; i < 20; i++) {
      poses.prepare(['happy']);
      const next = poses.pose('happy');
      expect(next).not.toBe(previous);
      previous = next;
    }
  });

  it('con una sola variante la reutiliza', () => {
    expect(poses.pose('sleeping')).toBe(poses.pose('sleeping'));
  });

  it('un mal resultado no recibe una cara de enojo', () => {
    expect([100, 80, 50, 20].map(moodForPercent)).toEqual(['proud', 'happy', 'happy', 'idle']);
  });
});
