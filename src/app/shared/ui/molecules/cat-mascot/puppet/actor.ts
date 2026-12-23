import { RandomSource } from '../../../../utils/random';
import { Act, IDLE_ACTS, REACTIONS, Reaction, SING, SLEEP, TALK_ACTS } from './acts';
import { Pose, REST, blend } from './pose';
import { applyAct, easeInOut } from './timeline';

const FPS = 60;
/** Cierre, pausa y apertura de un parpadeo, en segundos. */
const BLINK = { close: 0.07, shut: 0.03, open: 0.15 };
/** Sacudida rápida de una oreja, en segundos. */
const TWITCH = 0.28;

/** Lo que hace cuando no está reaccionando. */
export type Activity = 'idle' | 'talking' | 'singing' | 'sleeping';

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/**
 * Decide qué hace el gato en cada instante. No dibuja: recibe el tiempo que pasó y devuelve la
 * postura. Al cambiar de acto parte de la postura en la que esté, así que nunca hay saltos. Encima
 * del acto añade la vida: respira, parpadea, y las orejas y los bigotes siguen a la cabeza con
 * retraso, como si pesaran.
 */
export class CatActor {
  private act: Act;
  private reacting = false;
  private activity: Activity = 'idle';
  /** Segundos desde que empezó el acto. */
  private time = 0;
  private clock = 0;
  private idle: number;
  private talk = 0;
  private mouth = 0;
  private mouthTarget = 0;
  private pose: Pose;
  private from: Pose | null = null;
  private fade = 0;
  private blinkIn = 1.4;
  private twitchIn = 3;
  private twitchLeft = true;
  /** Dónde estaba la cabeza hace un instante: la diferencia mueve orejas y bigotes. */
  private lag: { y: number; r: number; face: number } | null = null;
  private readonly lastReaction = new Map<Reaction, Act>();

  /** `still`: movimiento reducido. Cambia de postura, pero cada una queda quieta. */
  constructor(
    private readonly random: RandomSource,
    private readonly still = false,
  ) {
    // Cada gato arranca en un punto distinto de su rutina.
    this.idle = still ? 0 : Math.floor(random() * IDLE_ACTS.length);
    this.act = IDLE_ACTS[this.idle];
    this.pose = this.compose();
  }

  setActivity(activity: Activity): void {
    if (this.activity === activity) return;
    const slow = activity === 'sleeping' || this.activity === 'sleeping';
    this.activity = activity;
    if (activity === 'talking') this.talk = Math.floor(this.random() * TALK_ACTS.length);
    if (!this.reacting) this.start(this.resting(), slow ? 0.6 : 0.2);
  }

  /** Apertura de la boca, de 0 a 100. */
  setMouth(open: number): void {
    if (!this.still) this.mouthTarget = Math.min(100, Math.max(0, open)) / 100;
  }

  react(reaction: Reaction): void {
    const all: readonly Act[] = REACTIONS[reaction];
    const fresh = all.filter((act) => act !== this.lastReaction.get(reaction) && act !== this.act);
    const options = fresh.length > 0 ? fresh : all;
    const act = options[Math.floor(this.random() * options.length)];
    this.lastReaction.set(reaction, act);
    this.start(act, 0.1);
    this.reacting = true;
  }

  /** Avanza `seconds` y devuelve la postura nueva. */
  advance(seconds: number): Pose {
    this.time += seconds;
    this.clock += seconds;
    while (this.time * FPS >= this.act.frames) this.finish();
    this.mouth += (this.mouthTarget - this.mouth) * (1 - Math.exp(-seconds * 38));

    const next = this.compose();
    if (this.still) return (this.pose = next);
    if (this.from) {
      const progress = this.time / this.fade;
      this.pose = blend(this.from, next, easeInOut(progress));
      if (progress >= 1) this.from = null;
    } else {
      this.pose = next;
    }
    return this.enliven({ ...this.pose }, seconds);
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
      this.start(this.resting(), 0.25);
    } else {
      this.idle = (this.idle + 1) % IDLE_ACTS.length;
      this.talk = (this.talk + 1) % TALK_ACTS.length;
      this.act = this.resting();
    }
    this.time = left;
  }

  private resting(): Act {
    switch (this.activity) {
      case 'sleeping':
        return SLEEP;
      case 'singing':
        return SING;
      case 'talking':
        return TALK_ACTS[this.talk];
      default:
        return IDLE_ACTS[this.idle];
    }
  }

  private compose(): Pose {
    const pose: Pose = { ...REST };
    pose['mouth.open'] = 0.9 * this.mouth;
    pose['mouth.wide'] = 0.78 + 0.27 * this.mouth;
    applyAct(this.act, this.still ? this.act.still : this.time * FPS, pose);
    return pose;
  }

  private enliven(pose: Pose, seconds: number): Pose {
    const breath = Math.sin(this.clock * 1.7);
    pose['body.sy'] += 0.005 * breath;
    pose['head.y'] -= 3.5 * Math.sin(this.clock * 1.7 - 0.5);

    const follow = 1 - Math.exp(-seconds * 11);
    this.lag ??= { y: pose['head.y'], r: pose['head.r'], face: pose['face.x'] };
    this.lag.y += (pose['head.y'] - this.lag.y) * follow;
    this.lag.r += (pose['head.r'] - this.lag.r) * follow;
    this.lag.face += (pose['face.x'] - this.lag.face) * follow;
    const fall = clamp(pose['head.y'] - this.lag.y, 60);
    const turn = clamp(pose['head.r'] - this.lag.r, 0.2) + (pose['face.x'] - this.lag.face) * 0.002;
    pose['earL.r'] += fall * 0.0028 - turn * 0.8;
    pose['earR.r'] -= fall * 0.0028 + turn * 0.8;
    pose['whiskersL.r'] += fall * 0.0035 - turn * 0.9;
    pose['whiskersR.r'] -= fall * 0.0035 + turn * 0.9;

    this.twitch(pose, seconds);
    this.blink(pose, seconds);
    return pose;
  }

  /** De vez en cuando sacude una oreja. */
  private twitch(pose: Pose, seconds: number): void {
    this.twitchIn -= seconds;
    if (this.twitchIn > 0) return;
    const progress = -this.twitchIn / TWITCH;
    if (progress >= 1) {
      this.twitchIn = 3 + this.random() * 6;
      this.twitchLeft = this.random() < 0.5;
      return;
    }
    const flick = 0.13 * Math.sin(progress * Math.PI * 3) * (1 - progress);
    if (this.twitchLeft) pose['earL.r'] -= flick;
    else pose['earR.r'] += flick;
  }

  /** Parpadea a ratos desiguales; una de cada cinco veces, doble. */
  private blink(pose: Pose, seconds: number): void {
    this.blinkIn -= seconds;
    if (this.blinkIn > 0) return;
    const elapsed = -this.blinkIn;
    const { close, shut, open } = BLINK;
    if (elapsed >= close + shut + open) {
      this.blinkIn = this.random() < 0.2 ? 0.06 : 1.8 + this.random() * 3.4;
      return;
    }
    const closed =
      elapsed < close
        ? easeInOut(elapsed / close)
        : 1 - easeInOut(Math.max(0, elapsed - close - shut) / open);
    pose['eyeL.open'] *= 1 - closed;
    pose['eyeR.open'] *= 1 - closed;
  }
}
