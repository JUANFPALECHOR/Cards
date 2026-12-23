import { InjectionToken } from '@angular/core';
import type { Rive, RiveFile } from '@rive-app/canvas-lite';

/** Mandos del gato animado. Son las entradas del view model `Gato` de `rive/gato/scene.rml`. */
export interface CatStage {
  setTalking(talking: boolean): void;
  setSleeping(sleeping: boolean): void;
  /** Apertura de la boca, de 0 (cerrada) a 100. */
  setMouth(open: number): void;
  react(reaction: 'happy' | 'angry'): void;
  /** Ajusta la resolución al tamaño visible del lienzo. */
  resize(): void;
  /** Detiene el movimiento y deja el dibujo quieto. */
  freeze(): void;
  dispose(): void;
}

export type CatStageFactory = (canvas: HTMLCanvasElement) => Promise<CatStage>;

/** Crea el gato sobre un lienzo; las pruebas lo sustituyen por un doble. */
export const CAT_STAGE = new InjectionToken<CatStageFactory>('CAT_STAGE', {
  providedIn: 'root',
  factory: () => createRiveStage,
});

type RiveModule = typeof import('@rive-app/canvas-lite');

/** Reproductor y archivo: se descargan una sola vez, la primera vez que un gato se ve. */
let shared: Promise<{ rive: RiveModule; file: RiveFile }> | null = null;

async function load(): Promise<{ rive: RiveModule; file: RiveFile }> {
  const module = await import('@rive-app/canvas-lite');
  const rive = (module as { default?: RiveModule }).default ?? module;
  // Servidos por la propia app (ver `assets` en angular.json), no desde un CDN.
  rive.RuntimeLoader.setWasmUrl('/rive/rive.wasm');
  rive.RuntimeLoader.setWasmFallbackUrl('/rive/rive_fallback.wasm');

  return new Promise((resolve, reject) => {
    const file = new rive.RiveFile({
      src: '/animations/gato.riv',
      enableRiveAssetCDN: false,
      onLoad: () => {
        // Una referencia propia: el archivo sigue vivo aunque no quede ningún gato en pantalla.
        file.getInstance();
        resolve({ rive, file });
      },
      onLoadError: () => reject(new Error('No se pudo cargar gato.riv')),
    });
    file.init().catch(reject);
  });
}

async function createRiveStage(canvas: HTMLCanvasElement): Promise<CatStage> {
  shared ??= load().catch((error: unknown) => {
    shared = null;
    throw error;
  });
  const { rive, file } = await shared;

  const instance = await new Promise<Rive>((resolve, reject) => {
    const created: Rive = new rive.Rive({
      canvas,
      riveFile: file,
      artboard: 'Gato',
      stateMachines: 'Gato',
      autoplay: true,
      autoBind: true,
      shouldDisableRiveListeners: true,
      layout: new rive.Layout({ fit: rive.Fit.Contain, alignment: rive.Alignment.BottomCenter }),
      onLoad: () => resolve(created),
      onLoadError: () => reject(new Error('No se pudo iniciar el gato')),
    });
  });
  instance.resizeDrawingSurfaceToCanvas();

  const inputs = instance.viewModelInstance;
  const talking = inputs?.boolean('hablando');
  const sleeping = inputs?.boolean('dormido');
  const mouth = inputs?.number('boca');
  const reactions = { happy: inputs?.trigger('feliz'), angry: inputs?.trigger('enojado') };

  return {
    setTalking: (value) => {
      if (talking) talking.value = value;
    },
    setSleeping: (value) => {
      if (sleeping) sleeping.value = value;
    },
    setMouth: (value) => {
      if (mouth) mouth.value = value;
    },
    react: (reaction) => reactions[reaction]?.trigger(),
    resize: () => instance.resizeDrawingSurfaceToCanvas(),
    freeze: () => instance.pause(),
    dispose: () => instance.cleanup(),
  };
}
