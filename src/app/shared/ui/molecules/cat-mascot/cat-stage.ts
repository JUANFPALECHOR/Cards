import { InjectionToken } from '@angular/core';
import { Reaction } from './puppet/acts';
import { Activity, CatActor } from './puppet/actor';
import { createPainter } from './puppet/draw';

/** Mandos del gato animado. */
export interface CatStage {
  setActivity(activity: Activity): void;
  /** Apertura de la boca, de 0 (cerrada) a 100. */
  setMouth(open: number): void;
  react(reaction: Reaction): void;
  /** Ajusta la resolución al tamaño visible del lienzo. */
  resize(): void;
  /** Fuera de pantalla no gasta batería. */
  setVisible(visible: boolean): void;
  dispose(): void;
}

export interface CatStageOptions {
  /** Movimiento reducido: cambia de postura sin animarse. */
  readonly still: boolean;
  /** Recorta la base en círculo. */
  readonly framed: boolean;
}

export type CatStageFactory = (
  canvas: HTMLCanvasElement,
  options: CatStageOptions,
) => Promise<CatStage>;

/** Crea el gato sobre un lienzo; las pruebas lo sustituyen por un doble. */
export const CAT_STAGE = new InjectionToken<CatStageFactory>('CAT_STAGE', {
  providedIn: 'root',
  factory: () => createStage,
});

/** Las piezas del dibujo, todas en una imagen: se descarga una vez para todos los gatos. */
let sheet: Promise<HTMLImageElement> | null = null;

function loadSheet(): Promise<HTMLImageElement> {
  sheet ??= (async () => {
    const image = new Image();
    image.src = '/animations/gato.webp';
    await image.decode();
    return image;
  })().catch((error: unknown) => {
    sheet = null;
    throw error;
  });
  return sheet;
}

async function createStage(
  canvas: HTMLCanvasElement,
  { still, framed }: CatStageOptions,
): Promise<CatStage> {
  const image = await loadSheet();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no permite dibujar en el lienzo');

  const paint = createPainter(ctx, image, framed);
  const actor = new CatActor(Math.random, still);
  let frame = 0;
  let last: number | null = null;

  const draw = (now: number) => {
    // Tras una pausa (pestaña oculta) sigue donde iba, sin saltarse movimientos.
    const seconds = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    paint(actor.advance(seconds), canvas.width);
    frame = requestAnimationFrame(draw);
  };
  const setVisible = (visible: boolean) => {
    cancelAnimationFrame(frame);
    last = null;
    if (visible) frame = requestAnimationFrame(draw);
  };
  const resize = () => {
    const size = Math.round(canvas.clientWidth * Math.min(3, window.devicePixelRatio || 1));
    if (size === 0 || size === canvas.width) return;
    canvas.width = size;
    canvas.height = size;
    // Cambiar el tamaño borra el lienzo: se repinta ya para que no parpadee.
    paint(actor.advance(0), size);
  };

  resize();
  setVisible(true);
  return {
    setActivity: (activity) => actor.setActivity(activity),
    setMouth: (open) => actor.setMouth(open),
    react: (reaction) => actor.react(reaction),
    resize,
    setVisible,
    dispose: () => cancelAnimationFrame(frame),
  };
}
