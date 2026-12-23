import { RandomSource } from '../../../../utils/random';
import { Act, IDLE_ACTS, REACTIONS, Reaction, SLEEP, TALK } from './acts';
import { Pose, REST, blend } from './pose';
import { applyAct, easeInOut } from './timeline';

const FPS = 60;
/** Cierre, pausa y apertura de un parpadeo, en segundos. */
const BLINK = { close: 0.075, shut: 0.035, open: 0.16 };

/**
 * Decide qué hace el gato en cada instante. No dibuja: recibe el tiempo que pasó y devuelve la
 * postura. Al cambiar de acto parte de la postura en la que esté, así que nunca hay saltos.
 */
export class CatActor {
  private act: Act = IDLE_ACTS[0];
  private reacting = false;
  /** Segundos desde que empezó el acto. */
  private time = 0;
  private idle = 0;
  private talking = false;
  private sleeping = false;
  private mouth = 0;
  private mouthTarget = 0;
  private pose: Pose = { ...REST };
  private from: Pose | null = null;
  private fade = 0;
  private blinkIn = 1.4;
  private readonly lastReaction = new Map<Reaction, Act>();

  /** `still`: movimiento reducido. Cambia de postura, pero cada una queda quieta. */
  constructor(
    private readonly random: RandomSource,
    private readonly still = false,
  ) {
    this.pose = this.compose();
  }

  setTalking(talking: boolean): void {
    if (this.talking === talking) return;
    this.talking = talking;
    if (!this.reacting) this.start(this.resting(), 0.2);
  }

  setSleeping(sleeping: boolean): void {
    if (this.sleeping === sleeping) return;
    this.sleeping = sleeping;
    if (!this.reacting) this.start(this.resting(), 0.5);
  }

  /** Apertura de la boca, de 0 a 100. */
  setMouth(open: number): void {
    if (!this.still) this.mouthTarget = Math.min(100, Math.max(0, open)) / 100;
  }

  react(reaction: Reaction): void {
    const options = REACTIONS[reaction].filter((act) => act !== this.lastReaction.get(reaction));
    const act = options[Math.floor(this.random() * options.length)];
    this.lastReaction.set(reaction, act);
    this.start(act, 0.08);
    this.reacting = true;
  }

  /** Avanza `seconds` y devuelve la postura nueva. */
  advance(seconds: number): Pose {
    this.time += seconds;
    while (this.time * FPS >= this.act.frames) this.finish();
    this.mouth += (this.mouthTarget - this.mouth) * (1 - Math.exp(-seconds * 38));
    this.blinkIn -= seconds;

    const next = this.compose();
    if (this.from && !this.still) {
      const progress = this.fade > 0 ? this.time / this.fade : 1;
      this.pose = blend(this.from, next, easeInOut(progress));
      if (progress >= 1) this.from = null;
    } else {
      this.pose = next;
    }
    return this.pose;
  }

  private start(act: Act, fade: number): void {
    this.from = this.pose;
    this.fade = fade;
    this.act = act;
    this.time = 0;
    this.reacting = false;
  }

  /** Terminó el acto: tras una reacción vuelve a lo suyo; si no, sigue sin corte con el siguiente. */
  private finish(): void {
    const left = this.time - this.act.frames / FPS;
    if (this.reacting) {
      this.start(this.resting(), 0.22);
    } else if (this.act !== SLEEP && this.act !== TALK) {
      this.idle = (this.idle + 1) % IDLE_ACTS.length;
      this.act = IDLE_ACTS[this.idle];
    }
    this.time = left;
  }

  private resting(): Act {
    if (this.sleeping) return SLEEP;
    return this.talking ? TALK : IDLE_ACTS[this.idle];
  }

  private compose(): Pose {
    const pose: Pose = { ...REST };
    if (!this.still) this.blink(pose);
    pose['mouth.sx'] = 0.7 + 0.16 * this.mouth;
    pose['mouth.sy'] = 0.66 * this.mouth;
    applyAct(this.act, this.still ? this.act.still : this.time * FPS, pose);
    return pose;
  }

  /** Parpadea a ratos desiguales; una de cada cinco veces, doble. */
  private blink(pose: Pose): void {
    const elapsed = -this.blinkIn;
    if (elapsed < 0) return;
    const { close, shut, open } = BLINK;
    if (elapsed >= close + shut + open) {
      this.blinkIn = this.random() < 0.2 ? 0.05 : 1.8 + this.random() * 3.4;
      return;
    }
    const closed =
      elapsed < close
        ? easeInOut(elapsed / close)
        : 1 - easeInOut(Math.max(0, elapsed - close - shut) / open);
    for (const [y, r, c] of [
      ['lidL.y', 'lidL.r', 'lidL.c'],
      ['lidR.y', 'lidR.r', 'lidR.c'],
    ] as const) {
      pose[y] += (48 - pose[y]) * closed;
      pose[r] *= 1 - closed;
      pose[c] += (14 - pose[c]) * closed;
    }
  }
}
