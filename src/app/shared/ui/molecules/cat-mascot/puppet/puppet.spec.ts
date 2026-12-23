import { seededRandom } from '../../../../utils/random';
import { Act, IDLE_ACTS, REACTIONS, Reaction, SING, SLEEP, TALK_ACTS } from './acts';
import { CatActor } from './actor';
import { CHANNELS, Pose, REST } from './pose';
import { applyAct, parseTrack, sample } from './timeline';

const REACTION_ACTS: readonly Act[] = Object.values(REACTIONS).flat();
const LOOPS: readonly Act[] = [SLEEP, SING, ...TALK_ACTS];
const ALL: readonly Act[] = [...IDLE_ACTS, ...REACTION_ACTS, ...LOOPS];

function poseAt(act: Act, frame: number): Pose {
  const pose = { ...REST };
  applyAct(act, frame, pose);
  return pose;
}

/** Valores que no se ven cuando los brazos están cruzados y la boca y los efectos, ocultos. */
const HIDDEN = /^(arm[LR]?\.|fist|hand|mouth\.wide|fx\.t|zed.\.t)/;
const VISIBLE = CHANNELS.filter((channel) => !HIDDEN.test(channel));

describe('pistas', () => {
  it('interpola entre cuadros y respeta los saltos', () => {
    const keys = parseTrack('0:0 10:100h 20:50l 30:60');
    expect(sample(keys, 0)).toBe(0);
    expect(sample(keys, 5)).toBeCloseTo(50, 1);
    expect(sample(keys, 19.9)).toBe(100);
    expect(sample(keys, 22)).toBeCloseTo(52);
    expect(sample(keys, 500)).toBe(60);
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
      expect(act.still).toBeLessThan(act.frames);
    }
  });

  it('empiezan y terminan en reposo, para enlazarse sin corte', () => {
    for (const act of [...IDLE_ACTS, ...REACTION_ACTS]) {
      for (const frame of [0, act.frames]) {
        const pose = poseAt(act, frame);
        for (const channel of VISIBLE) {
          // Los corazones se desvanecen con su avance, no con su opacidad.
          if (channel === 'fx.heart') continue;
          expect(pose[channel], `${channel} en ${frame} de ${act.frames}`).toBeCloseTo(
            REST[channel],
            5,
          );
        }
      }
    }
    for (const act of LOOPS) {
      const [start, end] = [poseAt(act, 0), poseAt(act, act.frames)];
      for (const channel of VISIBLE) expect(end[channel], channel).toBeCloseTo(start[channel], 5);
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

  it('cada reacción usa todos sus gestos y nunca repite el último', () => {
    for (const reaction of Object.keys(REACTIONS) as Reaction[]) {
      const actor = new CatActor(seededRandom(3), true);
      const seen = Array.from({ length: 50 }, () => {
        actor.react(reaction);
        return JSON.stringify(actor.advance(1 / 60));
      });
      const total = REACTIONS[reaction].length;
      expect(new Set(seen).size, reaction).toBe(total);
      if (total > 1)
        expect(
          seen.some((pose, i) => pose === seen[i - 1]),
          reaction,
        ).toBe(false);
    }
  });

  it('una reacción a mitad de otra no salta de postura', () => {
    for (let seed = 1; seed < 12; seed++) {
      const actor = new CatActor(seededRandom(seed));
      actor.react('happy');
      let before = run(actor, 0.6);
      actor.react('angry');
      run(actor, 3.5, (pose) => {
        expect(Math.abs(pose['head.y'] - before['head.y'])).toBeLessThan(26);
        expect(Math.abs(pose['head.r'] - before['head.r'])).toBeLessThan(0.05);
        before = pose;
      });
    }
  });

  it('vuelve a dormir después de reaccionar', () => {
    const actor = new CatActor(seededRandom(1));
    actor.setActivity('sleeping');
    actor.react('happy');
    expect(run(actor, 5)['mouth.round']).toBeCloseTo(0.9);
  });

  it('la boca sigue a la voz y se cierra al callar', () => {
    const actor = new CatActor(seededRandom(1));
    actor.setActivity('talking');
    actor.setMouth(100);
    expect(run(actor, 0.4)['mouth.open']).toBeCloseTo(0.9, 2);
    actor.setMouth(0);
    expect(run(actor, 0.4)['mouth.open']).toBeCloseTo(0, 2);
  });

  it('al bajar la cabeza de golpe las orejas se quedan atrás', () => {
    const actor = new CatActor(seededRandom(1));
    run(actor, 0.2);
    actor.react('angry');
    let most = 0;
    run(actor, 1, (pose) => (most = Math.max(most, Math.abs(pose['earL.r']))));
    expect(most).toBeGreaterThan(0.03);
  });

  it('parpadea a ratos', () => {
    const actor = new CatActor(seededRandom(5));
    actor.setActivity('talking');
    let blinks = 0;
    let wasClosed = false;
    run(actor, 20, (pose) => {
      const isClosed = pose['eyeL.open'] < 0.1;
      if (isClosed && !wasClosed) blinks++;
      wasClosed = isClosed;
    });
    expect(blinks).toBeGreaterThanOrEqual(4);
    expect(blinks).toBeLessThan(16);
  });

  it('con movimiento reducido cambia de postura pero cada una queda quieta', () => {
    const actor = new CatActor(seededRandom(1), true);
    const idle = { ...actor.advance(0) };
    run(actor, 1, (pose) => expect(pose).toEqual(idle));
    actor.react('angry');
    const angry = { ...actor.advance(1 / 60) };
    expect(angry).not.toEqual(idle);
    run(actor, 1, (pose) => expect(pose).toEqual(angry));
    expect(run(actor, 3)).toEqual(idle);
  });
});
