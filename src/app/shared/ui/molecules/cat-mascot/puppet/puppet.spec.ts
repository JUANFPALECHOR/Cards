import { seededRandom } from '../../../../utils/random';
import { IDLE_ACTS, REACTIONS, SLEEP, TALK } from './acts';
import { CatActor } from './actor';
import { CHANNELS, Pose, REST } from './pose';
import { applyAct, parseTrack, sample } from './timeline';

const ALL = [...IDLE_ACTS, ...REACTIONS.happy, ...REACTIONS.angry, SLEEP, TALK];

function poseAt(act: (typeof ALL)[number], frame: number): Pose {
  const pose = { ...REST };
  applyAct(act, frame, pose);
  return pose;
}

describe('pistas', () => {
  it('interpola entre cuadros y respeta los saltos', () => {
    const keys = parseTrack('0:0 10:100h 20:50');
    expect(sample(keys, 0)).toBe(0);
    expect(sample(keys, 5)).toBeCloseTo(50, 1);
    expect(sample(keys, 19.9)).toBe(100);
    expect(sample(keys, 500)).toBe(50);
  });

  it('avisa si un cuadro está mal escrito', () => {
    expect(() => parseTrack('0:1 9=2')).toThrow('9=2');
  });
});

describe('actos', () => {
  it('sus cuadros van en orden y caben en la duración', () => {
    for (const act of ALL) {
      for (const track of Object.values(act.tracks)) {
        const frames = parseTrack(track).map((key) => key.frame);
        expect(frames, track).toEqual([...new Set(frames)].sort((a, b) => a - b));
        expect(frames.at(-1), track).toBeLessThanOrEqual(act.frames);
      }
    }
  });

  it('los que se repiten o vuelven al reposo empiezan y terminan sin corte', () => {
    // Brazos, ojos sonrientes, boca abierta y zetas están ocultos en los extremos: su valor no se ve.
    const visible = CHANNELS.filter(
      (channel) => !/^(arm[LR]|hand|smile[LR].sy|mouth.sx|zed.\.[yr])/.test(channel),
    );
    for (const act of [...IDLE_ACTS, ...REACTIONS.happy, ...REACTIONS.angry]) {
      for (const frame of [0, act.frames]) {
        const pose = poseAt(act, frame);
        for (const channel of visible) expect(pose[channel], channel).toBeCloseTo(REST[channel], 5);
      }
    }
    for (const act of [SLEEP, TALK]) {
      const [start, end] = [poseAt(act, 0), poseAt(act, act.frames)];
      for (const channel of visible) expect(end[channel], channel).toBeCloseTo(start[channel], 5);
    }
  });
});

describe('CatActor', () => {
  const run = (actor: CatActor, seconds: number, each?: (pose: Pose) => void) => {
    let pose = actor.advance(0);
    for (let i = 0; i < seconds * 60; i++) {
      pose = actor.advance(1 / 60);
      each?.(pose);
    }
    return pose;
  };

  it('nunca repite la última reacción', () => {
    const actor = new CatActor(seededRandom(3));
    const seen = Array.from({ length: 30 }, () => {
      actor.react('happy');
      let arms = false;
      let laughing = false;
      run(actor, 2.2, (pose) => {
        arms ||= pose['armsUp.o'] > 0.5;
        laughing ||= pose['smileL.o'] > 0.5;
      });
      return arms ? 'cheer' : laughing ? 'laugh' : 'wink';
    });
    expect(seen.some((name, i) => name === seen[i - 1])).toBe(false);
    expect(new Set(seen).size).toBe(3);
  });

  it('una reacción a mitad de otra no salta de postura', () => {
    const actor = new CatActor(seededRandom(1));
    actor.react('happy');
    let before = run(actor, 0.5);
    actor.react('angry');
    run(actor, 1, (pose) => {
      expect(Math.abs(pose['head.y'] - before['head.y'])).toBeLessThan(30);
      expect(Math.abs(pose['head.r'] - before['head.r'])).toBeLessThan(0.08);
      before = pose;
    });
  });

  it('vuelve a hablar o a dormir después de reaccionar', () => {
    const actor = new CatActor(seededRandom(1));
    actor.setSleeping(true);
    actor.react('happy');
    expect(run(actor, 3)['smileL.sy']).toBeCloseTo(-0.5);
  });

  it('la boca sigue a la voz y se cierra al callar', () => {
    const actor = new CatActor(seededRandom(1));
    actor.setTalking(true);
    actor.setMouth(100);
    expect(run(actor, 0.4)['mouth.sy']).toBeCloseTo(0.66, 2);
    actor.setMouth(0);
    expect(run(actor, 0.4)['mouth.sy']).toBeCloseTo(0, 2);
  });

  it('parpadea a ratos', () => {
    const actor = new CatActor(seededRandom(5));
    let closed = 0;
    let wasClosed = false;
    run(actor, 20, (pose) => {
      const isClosed = pose['lidL.y'] > 40;
      if (isClosed && !wasClosed) closed++;
      wasClosed = isClosed;
    });
    expect(closed).toBeGreaterThanOrEqual(4);
    expect(closed).toBeLessThan(16);
  });

  it('con movimiento reducido cambia de postura pero cada una queda quieta', () => {
    const actor = new CatActor(seededRandom(1), true);
    const idle = { ...actor.advance(0) };
    run(actor, 1, (pose) => expect(pose).toEqual(idle));
    actor.react('angry');
    const angry = { ...actor.advance(1 / 60) };
    expect(angry).not.toEqual(idle);
    run(actor, 1, (pose) => expect(pose).toEqual(angry));
    expect(run(actor, 2)).toEqual(idle);
  });
});
