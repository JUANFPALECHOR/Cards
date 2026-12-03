import { Injectable, inject } from '@angular/core';
import { VocabularyRepository } from '../../vocabulary/data/vocabulary.repository';
import { VocabularyInput } from '../../vocabulary/models/vocabulary-item';
import { StudySet } from '../models/study-set';
import { StudySetsRepository } from './study-sets.repository';

const SAMPLE_WORDS: readonly VocabularyInput[] = [
  {
    term: 'luggage',
    translation: 'equipaje',
    example: 'I lost my luggage at the airport.',
    notes: null,
    pronunciation: 'LÁ-guich',
  },
  {
    term: 'boarding pass',
    translation: 'pase de abordar',
    example: 'Please show your boarding pass.',
    notes: null,
    pronunciation: 'BÓR-ding pas',
  },
  {
    term: 'to book',
    translation: 'reservar',
    example: 'We booked a room for two nights.',
    notes: 'También significa «libro» como sustantivo.',
    pronunciation: 'tu buk',
  },
  {
    term: 'delay',
    translation: 'retraso',
    example: 'There is a two-hour delay.',
    notes: null,
    pronunciation: 'di-LÉI',
  },
  {
    term: 'round trip',
    translation: 'ida y vuelta',
    example: 'A round trip ticket, please.',
    notes: null,
    pronunciation: 'ráund trip',
  },
  {
    term: 'sightseeing',
    translation: 'turismo / hacer turismo',
    example: 'We went sightseeing in Rome.',
    notes: null,
    pronunciation: 'SÁIT-sí-ing',
  },
  {
    term: 'customs',
    translation: 'aduana',
    example: 'You must go through customs.',
    notes: null,
    pronunciation: 'KÁS-toms',
  },
  {
    term: 'to check in',
    translation: 'registrarse',
    example: 'We can check in after 3 p.m.',
    notes: 'En hoteles y aeropuertos.',
    pronunciation: 'tu chek in',
  },
];

/** Crea un conjunto de ejemplo para probar la app sin tener que escribir palabras. */
@Injectable({ providedIn: 'root' })
export class SampleSetService {
  private readonly sets = inject(StudySetsRepository);
  private readonly vocabulary = inject(VocabularyRepository);

  async create(): Promise<StudySet> {
    const set = await this.sets.create({
      name: 'Ejemplo: Viajes',
      description: 'Conjunto de ejemplo para probar la app. Edítalo o elimínalo cuando quieras.',
    });
    // En orden, para que las palabras queden en el mismo orden que la lista.
    for (const word of SAMPLE_WORDS) await this.vocabulary.create(set.id, word);
    return { ...set, wordCount: SAMPLE_WORDS.length };
  }
}
