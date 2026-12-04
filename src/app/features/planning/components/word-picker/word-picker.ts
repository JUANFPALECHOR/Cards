import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Modal } from '../../../../shared/ui/organisms/modal/modal';
import { stripAccents } from '../../../../shared/utils/text';
import { WordEntry } from '../../../spaced-repetition/data/learning.repository';
import {
  LEARNING_STATUS_SHORT_LABELS,
  LearningStatus,
  learningStatusOf,
} from '../../../spaced-repetition/domain/learning-state';
import { PLAN_MAX_WORDS } from '../../domain/planning';

type Filter = 'all' | 'new' | 'learning' | 'difficult';

interface Group {
  readonly setId: string;
  readonly setName: string;
  readonly words: readonly { entry: WordEntry; status: LearningStatus }[];
}

const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'new', label: 'Nuevas' },
  { id: 'learning', label: 'Aprendiendo' },
  { id: 'difficult', label: 'Difíciles' },
];

/** Elegir a mano las palabras de hoy: búsqueda, filtros por estado y casillas por conjunto. */
@Component({
  selector: 'app-word-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Icon, Modal],
  templateUrl: './word-picker.html',
  styleUrl: './word-picker.scss',
})
export class WordPicker {
  readonly open = input(false, { transform: booleanAttribute });
  readonly words = input.required<readonly WordEntry[]>();
  /** Selección con la que se abre (el plan actual). */
  readonly initial = input<readonly string[]>([]);

  readonly closed = output<void>();
  readonly picked = output<string[]>();

  protected readonly filters = FILTERS;
  protected readonly max = PLAN_MAX_WORDS;
  protected readonly labels = LEARNING_STATUS_SHORT_LABELS;
  protected readonly query = signal('');
  protected readonly filter = signal<Filter>('all');
  protected readonly selected = signal<ReadonlySet<string>>(new Set());

  protected readonly groups = computed((): Group[] => {
    const query = key(this.query());
    const filter = this.filter();
    const groups = new Map<
      string,
      Group & { words: { entry: WordEntry; status: LearningStatus }[] }
    >();
    for (const entry of this.words()) {
      const status = learningStatusOf(entry.state);
      if (filter !== 'all' && status !== filter) continue;
      if (query && !key(entry.term).includes(query) && !key(entry.translation).includes(query)) {
        continue;
      }
      let group = groups.get(entry.setId);
      if (!group) {
        group = { setId: entry.setId, setName: entry.setName, words: [] };
        groups.set(entry.setId, group);
      }
      group.words.push({ entry, status });
    }
    return [...groups.values()];
  });

  protected readonly count = computed(() => this.selected().size);
  protected readonly full = computed(() => this.count() >= PLAN_MAX_WORDS);

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const initial = this.initial();
      untracked(() => {
        this.selected.set(new Set(initial));
        this.query.set('');
        this.filter.set('all');
      });
    });
  }

  protected isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  protected toggle(id: string): void {
    const next = new Set(this.selected());
    if (next.has(id)) next.delete(id);
    else if (next.size < PLAN_MAX_WORDS) next.add(id);
    this.selected.set(next);
  }

  /** Marca (o desmarca si ya estaban todas) las palabras visibles de un conjunto. */
  protected toggleGroup(group: Group): void {
    const ids = group.words.map((word) => word.entry.itemId);
    const next = new Set(this.selected());
    if (ids.every((id) => next.has(id))) ids.forEach((id) => next.delete(id));
    else for (const id of ids) if (next.size < PLAN_MAX_WORDS) next.add(id);
    this.selected.set(next);
  }

  protected groupChecked(group: Group): boolean {
    return group.words.every((word) => this.selected().has(word.entry.itemId));
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected save(): void {
    // Conserva el orden en que aparecen (conjunto y antigüedad).
    const order = this.words().map((entry) => entry.itemId);
    this.picked.emit(order.filter((id) => this.selected().has(id)));
  }
}

function key(text: string): string {
  return stripAccents(text.toLocaleLowerCase('es').trim());
}
