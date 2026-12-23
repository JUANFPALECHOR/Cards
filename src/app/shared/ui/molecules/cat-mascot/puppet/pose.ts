/**
 * Postura del gato: el valor de cada parte móvil en un instante.
 * `x`/`y` posición, `r` giro (radianes), `sx`/`sy` escala, `o` opacidad, `c` curva del párpado.
 * Las medidas son píxeles del dibujo original (1254 × 1254); `L`/`R` es izquierda/derecha en pantalla.
 */
export const REST = {
  'body.sx': 1,
  'body.sy': 1,
  'body.r': 0,
  'head.x': 0,
  'head.y': -470,
  'head.r': 0.03,
  'head.sx': 1,
  'head.sy': 1,
  'face.x': 0,
  'face.y': 0,
  'mask.x': 0,
  'mask.y': 0,
  'browL.y': 384,
  'browL.r': 0,
  'browR.y': 386,
  'browR.r': 0,
  'eyeL.o': 1,
  'eyeR.o': 1,
  'pupilL.x': 20,
  'pupilL.y': 2,
  'pupilR.x': -14,
  'pupilR.y': 2,
  'lidL.y': -13,
  'lidL.r': 0.12,
  'lidL.c': -4,
  'lidR.y': -13,
  'lidR.r': -0.12,
  'lidR.c': -4,
  'smileL.o': 0,
  'smileL.sy': 1,
  'smileR.o': 0,
  'smileR.sy': 1,
  'lip0.y': 522,
  'lip1.y': 547,
  'lip2.y': 534,
  'lip3.y': 551,
  'lip4.y': 524,
  'mouth.sx': 0.7,
  'mouth.sy': 0,
  'earL.r': 0,
  'earR.r': 0,
  'whiskersL.r': 0,
  'whiskersR.r': 0,
  'armsCrossed.o': 1,
  'armsUp.o': 0,
  'armL.sx': 1,
  'armL.sy': 1,
  'armL.r': 0,
  'handL.r': 0,
  'armR.sx': 1,
  'armR.sy': 1,
  'armR.r': 0,
  'handR.r': 0,
  'zed1.o': 0,
  'zed1.y': 400,
  'zed1.r': 0,
  'zed2.o': 0,
  'zed2.y': 260,
  'zed2.r': 0,
  'zed3.o': 0,
  'zed3.y': 120,
  'zed3.r': 0,
};

export type Channel = keyof typeof REST;
export type Pose = Record<Channel, number>;

export const CHANNELS = Object.keys(REST) as Channel[];

/** Postura intermedia: `amount` 0 = `from`, 1 = `to`. */
export function blend(from: Pose, to: Pose, amount: number): Pose {
  const pose = { ...to };
  if (amount >= 1) return pose;
  for (const channel of CHANNELS) {
    pose[channel] = from[channel] + (to[channel] - from[channel]) * amount;
  }
  return pose;
}
