import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { Icon, IconName } from '../../../shared/ui/atoms/icon/icon';
import { Modal } from '../../../shared/ui/organisms/modal/modal';
import { toSearchKey } from '../../../shared/utils/text';
import { LearningRepository, WordEntry } from '../../spaced-repetition/data/learning.repository';
import { LEARNING_STATUS_SHORT_LABELS } from '../../spaced-repetition/domain/learning-state';
import { StudySetsRepository } from '../../study-sets/data/study-sets.repository';
import { StudySet } from '../../study-sets/models/study-set';

interface PaletteItem {
  readonly id: string;
  readonly group: 'Ir a' | 'Conjuntos' | 'Palabras';
  readonly label: string;
  readonly detail: string | null;
  readonly icon: IconName;
  readonly link: readonly string[];
  readonly queryParams: Record<string, string> | null;
  /** Texto normalizado para buscar. */
  readonly key: string;
}

const PAGES: readonly Omit<PaletteItem, 'key' | 'group' | 'queryParams'>[] = [
  { id: 'p-home', label: 'Inicio', detail: 'Qué estudiar hoy', icon: 'star', link: ['/inicio'] },
  {
    id: 'p-study',
    label: 'Estudiar',
    detail: 'Todos los modos',
    icon: 'play',
    link: ['/estudiar'],
  },
  {
    id: 'p-review',
    label: 'Repaso inteligente',
    detail: 'Lo que toca repasar',
    icon: 'brain',
    link: ['/review'],
  },
  {
    id: 'p-match',
    label: 'Emparejar',
    detail: 'Juego contra el reloj',
    icon: 'bolt',
    link: ['/estudiar/emparejar'],
  },
  {
    id: 'p-story',
    label: 'Historia con tus palabras',
    detail: 'La IA escribe una historia con tus palabras',
    icon: 'book',
    link: ['/estudiar/historia'],
  },
  {
    id: 'p-music',
    label: 'Música con letra',
    detail: 'Escucha una canción y sigue la letra palabra por palabra',
    icon: 'music',
    link: ['/estudiar/musica'],
  },
  {
    id: 'p-inbox',
    label: 'Bandeja',
    detail: 'Decide qué palabras nuevas aprender ya',
    icon: 'stack',
    link: ['/bandeja'],
  },
  {
    id: 'p-hangman',
    label: 'Ahorcado',
    detail: 'Juego: adivina la palabra',
    icon: 'target',
    link: ['/estudiar/ahorcado'],
  },
  {
    id: 'p-rain',
    label: 'Lluvia de palabras',
    detail: 'Juego: escribe antes de que caigan',
    icon: 'sparkles',
    link: ['/estudiar/lluvia'],
  },
  {
    id: 'p-tf',
    label: 'Verdadero o falso',
    detail: 'Juego: un minuto contra el reloj',
    icon: 'check-circle',
    link: ['/estudiar/verdadero-falso'],
  },
  { id: 'p-sets', label: 'Mis palabras', detail: 'Tus conjuntos', icon: 'stack', link: ['/sets'] },
  {
    id: 'p-progress',
    label: 'Progreso',
    detail: 'Estadísticas y logros',
    icon: 'chart',
    link: ['/progress'],
  },
  {
    id: 'p-words',
    label: 'Avance por palabra',
    detail: 'Qué le falta a cada palabra',
    icon: 'target',
    link: ['/progress/words'],
  },
];

const MAX_WORDS = 8;

/**
 * Búsqueda rápida (Ctrl+K / ⌘K): salta a una pantalla, un conjunto o el conjunto de una palabra.
 * Los datos se cargan al abrirla por primera vez y se refrescan en cada apertura.
 */
@Component({
  selector: 'app-command-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Modal],
  host: { '(document:keydown)': 'onGlobalKey($event)' },
  styleUrl: './command-palette.scss',
  template: `
    <app-modal size="md" title="Buscar" [open]="open()" (closeRequested)="close()">
      <div class="search">
        <app-icon name="search" [size]="20" />
        <input
          #input
          type="search"
          role="combobox"
          aria-label="Buscar pantallas, conjuntos y palabras"
          aria-controls="palette-results"
          aria-autocomplete="list"
          [attr.aria-expanded]="results().length > 0"
          [attr.aria-activedescendant]="activeId()"
          placeholder="Busca una pantalla, un conjunto o una palabra…"
          autocomplete="off"
          spellcheck="false"
          [value]="query()"
          (input)="onInput($event)"
          (keydown)="onKey($event)"
        />
      </div>

      <ul id="palette-results" class="results" role="listbox" aria-label="Resultados">
        @for (item of results(); track item.id; let index = $index) {
          @if (index === 0 || results()[index - 1].group !== item.group) {
            <li class="group" role="presentation">{{ item.group }}</li>
          }
          <li
            [id]="'palette-' + item.id"
            role="option"
            class="result"
            [class.is-active]="index === active()"
            [attr.aria-selected]="index === active()"
            (click)="go(item)"
            (mousemove)="active.set(index)"
          >
            <span class="result-icon"><app-icon [name]="item.icon" [size]="18" /></span>
            <span class="result-text">
              <span class="result-label">{{ item.label }}</span>
              @if (item.detail) {
                <span class="result-detail">{{ item.detail }}</span>
              }
            </span>
            <app-icon class="result-go" name="chevron-right" [size]="16" />
          </li>
        } @empty {
          <li class="empty" role="presentation">
            {{ loading() ? 'Cargando…' : 'Sin resultados para «' + query() + '»' }}
          </li>
        }
      </ul>
      <p class="footer" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> moverse</span>
        <span><kbd>Enter</kbd> abrir</span>
        <span><kbd>Esc</kbd> cerrar</span>
      </p>
    </app-modal>
  `,
})
export class CommandPalette {
  private readonly router = inject(Router);
  private readonly studySets = inject(StudySetsRepository);
  private readonly learning = inject(LearningRepository);
  private readonly injector = inject(Injector);
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('input');

  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly active = signal(0);
  protected readonly loading = signal(false);
  private readonly sets = signal<readonly StudySet[]>([]);
  private readonly words = signal<readonly WordEntry[]>([]);

  private readonly items = computed((): PaletteItem[] => [
    ...PAGES.map((page) => ({
      ...page,
      group: 'Ir a' as const,
      queryParams: null,
      key: toSearchKey(`${page.label} ${page.detail}`),
    })),
    ...this.sets().map((set) => ({
      id: `s-${set.id}`,
      group: 'Conjuntos' as const,
      label: set.name,
      detail: `${set.wordCount} ${set.wordCount === 1 ? 'palabra' : 'palabras'}`,
      icon: 'stack' as IconName,
      link: ['/sets', set.id],
      queryParams: null,
      key: toSearchKey(`${set.name} ${set.description ?? ''}`),
    })),
    ...this.words().map((word) => ({
      id: `w-${word.itemId}`,
      group: 'Palabras' as const,
      label: `${word.term} · ${word.translation}`,
      detail: `${word.setName} · ${LEARNING_STATUS_SHORT_LABELS[word.state?.status ?? 'new']}`,
      icon: 'book' as IconName,
      link: ['/sets', word.setId],
      queryParams: null,
      key: toSearchKey(`${word.term} ${word.translation}`),
    })),
  ]);

  protected readonly results = computed(() => {
    const query = toSearchKey(this.query());
    if (!query) return this.items().filter((item) => item.group !== 'Palabras');
    const matches = this.items().filter((item) => item.key.includes(query));
    const words = matches.filter((item) => item.group === 'Palabras').slice(0, MAX_WORDS);
    return [...matches.filter((item) => item.group !== 'Palabras'), ...words];
  });

  protected readonly activeId = computed(() => {
    const item = this.results()[this.active()];
    return item ? `palette-${item.id}` : null;
  });

  show(): void {
    if (this.open()) return;
    this.query.set('');
    this.active.set(0);
    this.open.set(true);
    afterNextRender(() => this.input()?.nativeElement.focus(), { injector: this.injector });
    void this.loadData();
  }

  protected close(): void {
    this.open.set(false);
  }

  protected onGlobalKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (this.open()) this.close();
      else this.show();
    }
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.active.set(0);
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown' && count > 0) {
      event.preventDefault();
      this.active.update((index) => (index + 1) % count);
      this.scrollActive();
    } else if (event.key === 'ArrowUp' && count > 0) {
      event.preventDefault();
      this.active.update((index) => (index - 1 + count) % count);
      this.scrollActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = this.results()[this.active()];
      if (item) this.go(item);
    }
  }

  protected go(item: PaletteItem): void {
    this.close();
    void this.router.navigate([...item.link], { queryParams: item.queryParams ?? undefined });
  }

  private scrollActive(): void {
    afterNextRender(
      () => document.getElementById(this.activeId() ?? '')?.scrollIntoView({ block: 'nearest' }),
      { injector: this.injector },
    );
  }

  private async loadData(): Promise<void> {
    this.loading.set(true);
    try {
      const [sets, words] = await Promise.all([this.studySets.list(), this.learning.getWords()]);
      this.sets.set(sets);
      this.words.set(words);
    } catch {
      // Sin datos solo quedan las pantallas: la búsqueda sigue siendo útil.
    } finally {
      this.loading.set(false);
    }
  }
}
