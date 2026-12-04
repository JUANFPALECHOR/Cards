import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { startOfLocalDay } from '../../../../shared/utils/dates';
import { pluralize } from '../../../../shared/utils/text';
import { WordEntry } from '../../../spaced-repetition/data/learning.repository';
import { learningStatusOf } from '../../../spaced-repetition/domain/learning-state';
import { StudySet } from '../../../study-sets/models/study-set';
import {
  PLAN_MAX_WORDS,
  SURPRISE_WORDS,
  inboxOf,
  planFromSet,
  surprisePick,
} from '../../domain/planning';
import { PlanningStore } from '../../state/planning.store';
import { WordPicker } from '../word-picker/word-picker';

/** Palabras del conjunto que entran al plan (las que más falta aprender). */
const SET_PLAN_WORDS = 15;

/**
 * «¿Qué quieres aprender hoy?»: eliges palabras sueltas, un conjunto o una sorpresa, y esas
 * palabras van primero en Repasar durante el día. Con plan activo muestra tu avance de hoy.
 */
@Component({
  selector: 'app-today-plan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, Icon, WordPicker],
  templateUrl: './today-plan.html',
  styleUrl: './today-plan.scss',
})
export class TodayPlanCard {
  readonly words = input.required<readonly WordEntry[]>();
  readonly sets = input.required<readonly StudySet[]>();

  protected readonly planning = inject(PlanningStore);
  protected readonly pickerOpen = signal(false);
  protected readonly choosingSet = signal(false);
  protected readonly chosenSet = signal<string>('');
  protected readonly focusWeek = signal(false);

  private readonly candidates = computed(() =>
    this.words().map((word) => ({ ...word, status: learningStatusOf(word.state) })),
  );

  protected readonly inbox = computed(
    () =>
      inboxOf(
        this.candidates().filter((word) => word.status === 'new'),
        this.planning.triage(),
      ).length,
  );

  /** Palabras del plan con si ya las practicaste hoy. */
  protected readonly planWords = computed(() => {
    const ids = this.planning.planIds();
    const byId = new Map(this.words().map((word) => [word.itemId, word]));
    const today = startOfLocalDay(new Date()).getTime();
    return ids
      .map((id) => byId.get(id))
      .filter((word): word is WordEntry => word !== undefined)
      .map((word) => ({
        word,
        done: (word.state?.lastAttemptAt.getTime() ?? 0) >= today,
      }));
  });
  protected readonly doneCount = computed(
    () => this.planWords().filter((item) => item.done).length,
  );
  protected readonly percent = computed(() => {
    const total = this.planWords().length;
    return total ? Math.round((100 * this.doneCount()) / total) : 0;
  });
  protected readonly selectableSets = computed(() =>
    this.sets().filter((set) => set.wordCount > 0),
  );

  protected wordsLabel(count: number): string {
    return pluralize(count, 'palabra', 'palabras');
  }

  protected openPicker(): void {
    this.choosingSet.set(false);
    this.pickerOpen.set(true);
  }

  protected onPicked(ids: string[]): void {
    this.pickerOpen.set(false);
    this.planning.setPlan(ids, 'Elegidas por ti');
  }

  protected toggleSetChooser(): void {
    this.choosingSet.update((open) => !open);
    if (!this.chosenSet()) this.chosenSet.set(this.selectableSets()[0]?.id ?? '');
  }

  protected onSetChange(event: Event): void {
    this.chosenSet.set((event.target as HTMLSelectElement).value);
  }

  protected planSet(): void {
    const set = this.sets().find((item) => item.id === this.chosenSet());
    if (!set) return;
    const picked = planFromSet(this.candidates(), set.id, SET_PLAN_WORDS);
    if (picked.length === 0) {
      this.planning.setPlan([], '');
      return;
    }
    this.planning.setPlan(
      picked.map((word) => word.itemId),
      set.name,
    );
    if (this.focusWeek()) this.planning.setFocus(set.id, set.name);
    this.choosingSet.set(false);
  }

  protected surprise(): void {
    const pool = this.candidates()
      .filter((word) => word.status !== 'learned')
      .map((word) => ({ ...word, isNew: word.status === 'new' }));
    const picked = surprisePick(pool, SURPRISE_WORDS, `${this.planning.today()}-${Date.now()}`);
    this.planning.setPlan(
      picked.map((word) => word.itemId),
      'Sorpresa',
    );
  }

  protected readonly maxWords = PLAN_MAX_WORDS;
  protected readonly surpriseCount = SURPRISE_WORDS;
}
