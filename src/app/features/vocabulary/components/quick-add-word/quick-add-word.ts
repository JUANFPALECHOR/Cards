import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { ToastService } from '../../../../core/feedback/toast.service';
import { toAppError } from '../../../../core/supabase/app-error';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { readPref } from '../../../../shared/utils/local-prefs';
import { StudySetsRepository } from '../../../study-sets/data/study-sets.repository';
import { LAST_SET_PREF, LastSetPref } from '../../../study-sets/models/last-set';
import { StudySet } from '../../../study-sets/models/study-set';
import { VocabularyRepository } from '../../data/vocabulary.repository';
import { VocabularyEvents } from '../../state/vocabulary-events';
import {
  VocabularyFormDialog,
  VocabularySaveRequest,
} from '../vocabulary-form-dialog/vocabulary-form-dialog';

/** Rutas donde el botón estorbaría (sesiones de estudio y juego). */
const HIDDEN_ON = [
  /\/flashcards$/,
  /\/quiz$/,
  /^\/estudiar\/(flashcards|cuestionario|emparejar|ahorcado|lluvia|verdadero-falso|historia)/,
  /^\/bandeja/,
  /^\/review/,
];

/**
 * Botón flotante «+ Palabra»: agrega vocabulario desde cualquier pantalla, eligiendo el conjunto
 * en el mismo diálogo (con autocompletado con IA). Preselecciona el conjunto abierto o el último.
 */
@Component({
  selector: 'app-quick-add-word',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Icon, VocabularyFormDialog],
  styleUrl: './quick-add-word.scss',
  template: `
    @if (visible()) {
      <button type="button" class="fab" (click)="openDialog()" aria-haspopup="dialog">
        <app-icon name="plus" [size]="22" />
        <span class="fab-label">Palabra</span>
        <span class="sr-only">Agregar una palabra</span>
      </button>
    }

    <app-vocabulary-form-dialog
      [open]="open()"
      [saving]="saving()"
      [serverError]="saveError()"
      [resetToken]="resetToken()"
      [setId]="setId()"
      (save)="save($event)"
      (dismissed)="open.set(false)"
    >
      <div formPrefix class="set-picker">
        @if (sets() === null) {
          <p class="hint">Cargando tus conjuntos…</p>
        } @else if (sets()!.length === 0) {
          <p class="hint">
            Primero necesitas un conjunto.
            <a routerLink="/sets" (click)="open.set(false)">Crear un conjunto</a>
          </p>
        } @else {
          <label class="label" for="quick-add-set">Conjunto</label>
          <div class="select-wrap">
            <select id="quick-add-set" [ngModel]="setId()" (ngModelChange)="setId.set($event)">
              @for (set of sets(); track set.id) {
                <option [value]="set.id">{{ set.name }}</option>
              }
            </select>
            <app-icon class="chevron" name="chevron-down" [size]="18" />
          </div>
        }
      </div>
    </app-vocabulary-form-dialog>
  `,
})
export class QuickAddWord {
  private readonly router = inject(Router);
  private readonly studySets = inject(StudySetsRepository);
  private readonly vocabulary = inject(VocabularyRepository);
  private readonly events = inject(VocabularyEvents);
  private readonly toast = inject(ToastService);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly visible = computed(() => {
    const path = this.url().split('?')[0];
    return !HIDDEN_ON.some((pattern) => pattern.test(path));
  });

  protected readonly open = signal(false);
  protected readonly sets = signal<readonly StudySet[] | null>(null);
  protected readonly setId = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly resetToken = signal(0);

  protected async openDialog(): Promise<void> {
    this.saveError.set(null);
    this.resetToken.update((token) => token + 1);
    this.open.set(true);
    try {
      const sets = await this.studySets.list();
      this.sets.set(sets);
      this.setId.set(this.preferredSet(sets));
    } catch (error) {
      this.sets.set([]);
      this.saveError.set(toAppError(error).message);
    }
  }

  protected async save({ input, addAnother }: VocabularySaveRequest): Promise<void> {
    const setId = this.setId();
    if (!setId) {
      this.saveError.set('Elige un conjunto para guardar la palabra.');
      return;
    }
    const setName = this.sets()?.find((set) => set.id === setId)?.name ?? 'tu conjunto';
    this.saving.set(true);
    this.saveError.set(null);
    try {
      await this.vocabulary.create(setId, input);
      this.events.notify(setId);
      if (addAnother) {
        this.resetToken.update((token) => token + 1);
        this.toast.success(`«${input.term}» agregada a ${setName}. Escribe la siguiente.`);
      } else {
        this.open.set(false);
        this.toast.success(`«${input.term}» agregada a ${setName}.`);
      }
    } catch (error) {
      this.saveError.set(toAppError(error).message);
    } finally {
      this.saving.set(false);
    }
  }

  /** El conjunto abierto en pantalla, si no el último visitado, si no el más reciente. */
  private preferredSet(sets: readonly StudySet[]): string | null {
    const fromUrl = /^\/sets\/([^/?]+)/.exec(this.url())?.[1];
    const last = readPref<LastSetPref | null>(LAST_SET_PREF, null)?.id;
    for (const candidate of [fromUrl, last]) {
      if (candidate && sets.some((set) => set.id === candidate)) return candidate;
    }
    return sets[0]?.id ?? null;
  }
}
