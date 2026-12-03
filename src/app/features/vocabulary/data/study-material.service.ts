import { Injectable, inject } from '@angular/core';
import { StudySetsRepository } from '../../study-sets/data/study-sets.repository';
import { StudySet } from '../../study-sets/models/study-set';
import { VocabularyItem } from '../models/vocabulary-item';
import { VocabularyRepository } from './vocabulary.repository';

export interface StudyMaterial {
  readonly set: StudySet;
  readonly items: readonly VocabularyItem[];
}

/** Identificador del conjunto virtual que agrupa todo el vocabulario del usuario. */
export const ALL_WORDS_ID = 'todo';

export function isAllWords(setId: string | null | undefined): boolean {
  return setId === ALL_WORDS_ID;
}

/** Carga un conjunto con su vocabulario (flashcards y cuestionarios), o todo el vocabulario. */
@Injectable({ providedIn: 'root' })
export class StudyMaterialService {
  private readonly sets = inject(StudySetsRepository);
  private readonly vocabulary = inject(VocabularyRepository);

  async load(setId: string): Promise<StudyMaterial> {
    if (isAllWords(setId)) {
      const items = await this.vocabulary.listAll();
      const now = new Date().toISOString();
      return {
        set: {
          id: ALL_WORDS_ID,
          name: 'Todo mi vocabulario',
          description: null,
          wordCount: items.length,
          createdAt: now,
          updatedAt: now,
        },
        items,
      };
    }
    const [set, items] = await Promise.all([
      this.sets.get(setId),
      this.vocabulary.listBySet(setId),
    ]);
    return { set, items };
  }
}
