import { Injectable, signal } from '@angular/core';

export interface VocabularyChange {
  readonly setId: string;
  /** Contador creciente: cada cambio es distinto aunque sea en el mismo conjunto. */
  readonly sequence: number;
}

/**
 * Aviso global de que cambió el vocabulario de un conjunto desde fuera de su pantalla
 * (p. ej. el botón «+ Palabra»), para que las vistas abiertas se actualicen.
 */
@Injectable({ providedIn: 'root' })
export class VocabularyEvents {
  private sequence = 0;
  private readonly last = signal<VocabularyChange | null>(null);
  readonly changed = this.last.asReadonly();

  notify(setId: string): void {
    this.last.set({ setId, sequence: ++this.sequence });
  }
}
