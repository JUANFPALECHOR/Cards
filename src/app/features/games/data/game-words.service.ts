import { Injectable, inject } from '@angular/core';
import { LearningRepository } from '../../spaced-repetition/data/learning.repository';
import { GameWord } from '../domain/game-word';

export interface GameWords {
  readonly words: readonly GameWord[];
  /** Nombre del conjunto cuando se juega con uno solo. */
  readonly setName: string | null;
}

/** Vocabulario para los juegos: todo, o el de un conjunto (?set=). */
@Injectable({ providedIn: 'root' })
export class GameWordsService {
  private readonly learning = inject(LearningRepository);

  async load(setId: string | null | undefined): Promise<GameWords> {
    const all = await this.learning.getWords();
    const words = setId ? all.filter((word) => word.setId === setId) : all;
    return {
      words: words.map((word) => ({
        id: word.itemId,
        term: word.term.trim(),
        translation: word.translation.trim(),
      })),
      setName: setId ? (words[0]?.setName ?? null) : null,
    };
  }
}
