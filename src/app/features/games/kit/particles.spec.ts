import { seededRandom } from '../../../shared/utils/random';
import { ParticleField } from './particles';

const run = (field: ParticleField, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) field.advance(1 / 60);
};

describe('ParticleField', () => {
  it('los efectos terminan solos', () => {
    const field = new ParticleField(seededRandom(1));
    field.burst({ x: 0, y: 0 }, { colors: ['red'] });
    field.ring({ x: 0, y: 0 }, 'red');
    field.text({ x: 0, y: 0 }, '+10', 'red');
    expect(field.active).toBe(true);
    run(field, 1.1);
    expect(field.active).toBe(false);
  });

  it('no pasa del tope de partículas aunque se acumulen explosiones', () => {
    const field = new ParticleField(seededRandom(1));
    for (let i = 0; i < 60; i++) field.burst({ x: 0, y: 0 }, { colors: ['red'], count: 50 });
    expect(field.count).toBeLessThanOrEqual(420);
  });

  it('el proyectil avisa una vez al llegar, también con movimiento reducido', () => {
    for (const calm of [false, true]) {
      const field = new ParticleField(seededRandom(1), calm);
      const hit = vi.fn(() => field.text({ x: 0, y: 0 }, '-1', 'red'));
      field.comet({ x: 0, y: 0 }, { x: 50, y: 50 }, 'red', hit);
      run(field, 0.5);
      expect(hit).toHaveBeenCalledOnce();
      expect(field.active).toBe(true);
    }
  });

  it('con movimiento reducido no hay explosiones', () => {
    const field = new ParticleField(seededRandom(1), true);
    field.burst({ x: 0, y: 0 }, { colors: ['red'] });
    field.confetti(300, ['red']);
    field.ring({ x: 0, y: 0 }, 'red');
    expect(field.active).toBe(false);
  });
});
