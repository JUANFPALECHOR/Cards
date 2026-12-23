/**
 * Postura del gato: el valor de cada parte móvil en un instante. Casi todo son desplazamientos
 * respecto al dibujo original, así que en reposo valen 0 (o 1, si son escalas o aperturas).
 *
 * `x`/`y` desplazamiento en píxeles del dibujo (1254 de ancho), `r` giro en radianes, `sx`/`sy`/`s`
 * escala. `L`/`R` es izquierda/derecha en pantalla.
 */
export const REST = {
  'body.x': 0,
  'body.y': 0,
  'body.r': 0,
  'body.sx': 1,
  'body.sy': 1,
  'head.x': 0,
  'head.y': 0,
  'head.r': 0,
  'head.sx': 1,
  'head.sy': 1,
  /** Los rasgos se deslizan sobre la cabeza: da la sensación de que gira. */
  'face.x': 0,
  'face.y': 0,
  'earL.r': 0,
  'earR.r': 0,
  'whiskersL.r': 0,
  'whiskersR.r': 0,

  /** 0 cerrado · 1 como en el dibujo (a media asta) · 2 abierto del todo. */
  'eyeL.open': 1,
  'eyeR.open': 1,
  /** 1 = ojo sonriente (^). */
  'eyeL.smile': 0,
  'eyeR.smile': 0,
  /** Cuánto baja el párpado junto a la nariz: enojo si es positivo, pena si es negativo. */
  'eyes.slant': 0,
  /** Cuánto sube el párpado de abajo. */
  'eyes.squint': 0,
  'gaze.x': 0,
  'gaze.y': 0,
  'pupils.s': 1,
  /** Brillo en los ojos (ilusión). */
  'eyes.shine': 0,
  'browL.y': 0,
  'browL.r': 0,
  'browR.y': 0,
  'browR.r': 0,

  /** -1 triste · 0 sonrisa pícara del dibujo · 1 sonrisa grande. */
  'mouth.curve': 0,
  'mouth.x': 0,
  'mouth.open': 0,
  'mouth.wide': 1,
  /** 1 = boca en «o» (bostezo, silbido, sorpresa). */
  'mouth.round': 0,
  /** 1 = grito, con las comisuras hacia abajo y colmillos. */
  'mouth.shout': 0,
  /** Lengua afuera. */
  tongue: 0,

  /** Qué brazos se ven: 0 cruzados · 1 arriba · 2 un brazo libre · 3 mano en la barbilla. */
  arms: 0,
  /** Mano del brazo libre: 0 palma · 1 pulgar arriba · 2 trofeo. */
  hand: 0,
  'armL.r': 0,
  'armL.s': 1,
  'armR.r': 0,
  'armR.s': 1,
  'fistL.r': 0,
  'fistR.r': 0,
  'arm.r': 0,
  'arm.y': 0,
  'hand.r': 0,

  /** Efectos: 0 oculto · 1 a la vista. `fx.t` es su avance, para que floten. */
  'fx.t': 0,
  'fx.vein': 0,
  'fx.sweat': 0,
  'fx.sparks': 0,
  'fx.notes': 0,
  'fx.idea': 0,
  'fx.heart': 0,
  'fx.blush': 0,
  'zed1.o': 0,
  'zed1.t': 0,
  'zed2.o': 0,
  'zed2.t': 0,
  'zed3.o': 0,
  'zed3.t': 0,
};

export type Channel = keyof typeof REST;
export type Pose = Record<Channel, number>;

export const CHANNELS = Object.keys(REST) as Channel[];

/** Son opciones, no medidas: no tienen valores intermedios. */
const CHOICES: ReadonlySet<Channel> = new Set<Channel>(['arms', 'hand']);

/** Postura intermedia: `amount` 0 = `from`, 1 = `to`. */
export function blend(from: Pose, to: Pose, amount: number): Pose {
  const pose = { ...to };
  if (amount >= 1) return pose;
  for (const channel of CHANNELS) {
    if (CHOICES.has(channel)) continue;
    pose[channel] = from[channel] + (to[channel] - from[channel]) * amount;
  }
  return pose;
}
