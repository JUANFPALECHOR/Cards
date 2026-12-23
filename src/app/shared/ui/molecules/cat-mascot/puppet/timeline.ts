import { Act } from './acts';
import { CHANNELS, Channel, Pose } from './pose';

type Ease = (progress: number) => number;

interface Key {
  readonly frame: number;
  readonly value: number;
  readonly ease: Ease;
}

/** Curva de Bézier como la `cubic-bezier()` de CSS. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const at = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 18; i++) {
      const middle = (low + high) / 2;
      if (at(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return at(y1, y2, (low + high) / 2);
  };
}

export const easeInOut = cubicBezier(0.42, 0, 0.58, 1);
const easeOut = cubicBezier(0.2, 0.7, 0.3, 1);
const bounce = cubicBezier(0.34, 1.56, 0.64, 1);
const linear: Ease = (progress) => progress;
const hold: Ease = () => 0;

const EASES: Record<string, Ease> = {
  '': easeInOut,
  o: easeOut,
  b: bounce,
  l: linear,
  h: hold,
};

/** Lee una pista escrita como `0:1 9:0.9o 20:1.075` (ver `Act`). */
export function parseTrack(track: string): readonly Key[] {
  return track.split(' ').map((token) => {
    const match = /^(\d+):(-?[\d.]+)([oblh]?)$/.exec(token);
    if (!match) throw new Error(`Cuadro mal escrito: «${token}»`);
    return { frame: Number(match[1]), value: Number(match[2]), ease: EASES[match[3]] };
  });
}

/** Valor de una pista en un cuadro cualquiera, también entre dos cuadros enteros. */
export function sample(keys: readonly Key[], frame: number): number {
  let index = 0;
  while (index < keys.length - 1 && keys[index + 1].frame <= frame) index++;
  const from = keys[index];
  const to = keys[index + 1];
  if (!to || frame <= from.frame) return from.value;
  const progress = (frame - from.frame) / (to.frame - from.frame);
  return from.value + (to.value - from.value) * from.ease(progress);
}

const parsed = new WeakMap<Act, readonly (readonly [Channel, readonly Key[]])[]>();

/** Escribe sobre `pose` lo que el acto mueve en ese cuadro; lo demás queda como estaba. */
export function applyAct(act: Act, frame: number, pose: Pose): void {
  let tracks = parsed.get(act);
  if (!tracks) {
    tracks = CHANNELS.flatMap((channel) => {
      const track = act.tracks[channel];
      return track === undefined ? [] : [[channel, parseTrack(track)] as const];
    });
    parsed.set(act, tracks);
  }
  for (const [channel, keys] of tracks) pose[channel] = sample(keys, frame);
}
