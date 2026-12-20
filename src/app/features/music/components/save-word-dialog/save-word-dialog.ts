import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../../../../core/feedback/toast.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { toAppError } from '../../../../core/supabase/app-error';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { StudySetsRepository } from '../../../study-sets/data/study-sets.repository';
import { STUDY_SET_NAME_MAX, StudySet } from '../../../study-sets/models/study-set';
import { VocabularyRepository } from '../../../vocabulary/data/vocabulary.repository';
import { VocabularyEvents } from '../../../vocabulary/state/vocabulary-events';
import {
  VocabularyFormDialog,
  VocabularyPrefill,
  VocabularySaveRequest,
} from '../../../vocabulary/components/vocabulary-form-dialog/vocabulary-form-dialog';

const NEW_SET = '__new__';

/**
 * Guarda una palabra de la letra en un conjunto: eliges uno de tus conjuntos o creas uno nuevo
 * en el mismo diálogo. La palabra y la línea de la canción (como ejemplo) llegan ya escritas;
 * la traducción se escribe a mano o con IA.
 */
@Component({
  selector: 'app-save-word-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Icon, VocabularyFormDialog],
  styleUrl: './save-word-dialog.scss',
  template: `
    <app-vocabulary-form-dialog
      [open]="open()"
      [saving]="saving()"
      [serverError]="saveError()"
      [resetToken]="resetToken()"
      [setId]="choice() === newSet ? null : choice()"
      [prefill]="prefill()"
      (save)="save($event)"
      (dismissed)="closed.emit()"
    >
      <div formPrefix class="set-picker">
        <p class="from-song"><app-icon name="music" [size]="16" /> De «{{ songTitle() }}»</p>
        @if (sets() === null) {
          <p class="hint">Cargando tus conjuntos…</p>
        } @else {
          <label class="label" for="song-word-set">Guardar en</label>
          <div class="select-wrap">
            <select id="song-word-set" [ngModel]="choice()" (ngModelChange)="choice.set($event)">
              @for (set of sets(); track set.id) {
                <option [value]="set.id">{{ set.name }} ({{ set.wordCount }})</option>
              }
              <option [value]="newSet">+ Crear un conjunto nuevo</option>
            </select>
            <app-icon class="chevron" name="chevron-down" [size]="18" />
          </div>
          @if (choice() === newSet) {
            <div class="new-set">
              <label class="label" for="song-word-new-set">Nombre del conjunto nuevo</label>
              <input
                id="song-word-new-set"
                type="text"
                autocomplete="off"
                [maxlength]="nameMax"
                [ngModel]="newName()"
                (ngModelChange)="newName.set($event)"
                placeholder="Por ejemplo: Canciones"
              />
              @if (nameError()) {
                <p class="error" role="alert">{{ nameError() }}</p>
              }
            </div>
          }
        }
      </div>
    </app-vocabulary-form-dialog>
  `,
})
export class SaveWordDialog {
  readonly open = input(false);
  readonly term = input('');
  /** Línea de la canción donde aparece la palabra. */
  readonly example = input<string | null>(null);
  readonly songTitle = input('');

  readonly closed = output<void>();
  /** Término guardado (para marcarlo en la letra). */
  readonly saved = output<string>();

  private readonly studySets = inject(StudySetsRepository);
  private readonly vocabulary = inject(VocabularyRepository);
  private readonly events = inject(VocabularyEvents);
  private readonly toast = inject(ToastService);
  private readonly settings = inject(UserSettingsStore);

  protected readonly newSet = NEW_SET;
  protected readonly nameMax = STUDY_SET_NAME_MAX;
  protected readonly sets = signal<readonly StudySet[] | null>(null);
  protected readonly choice = signal<string>(NEW_SET);
  protected readonly newName = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly nameError = signal<string | null>(null);
  protected readonly resetToken = signal(0);

  protected readonly prefill = computed<VocabularyPrefill>(() => ({
    term: this.term(),
    example: this.example(),
  }));

  constructor() {
    effect(() => {
      if (!this.open()) return;
      untracked(() => void this.prepare());
    });
  }

  private async prepare(): Promise<void> {
    this.saveError.set(null);
    this.nameError.set(null);
    this.newName.set('Canciones');
    try {
      const sets = await this.studySets.list();
      this.sets.set(sets);
      const last = this.settings.settings().lastSetId;
      const preferred = sets.find((set) => set.id === last) ?? sets[0];
      this.choice.set(preferred?.id ?? NEW_SET);
    } catch (error) {
      this.sets.set([]);
      this.choice.set(NEW_SET);
      this.saveError.set(toAppError(error).message);
    }
  }

  protected async save({ input, addAnother }: VocabularySaveRequest): Promise<void> {
    this.saveError.set(null);
    this.nameError.set(null);
    let setId = this.choice();
    const creating = setId === NEW_SET;
    const name = this.newName().trim().replace(/\s+/g, ' ');
    if (creating && !name) {
      this.nameError.set('Escribe un nombre para el conjunto nuevo.');
      return;
    }
    this.saving.set(true);
    try {
      let setName = this.sets()?.find((set) => set.id === setId)?.name ?? '';
      if (creating) {
        const created = await this.studySets.create({
          name: name.slice(0, STUDY_SET_NAME_MAX),
          description: 'Palabras guardadas desde Música con letra.',
        });
        this.sets.update((list) => [created, ...(list ?? [])]);
        this.choice.set(created.id);
        setId = created.id;
        setName = created.name;
      }
      await this.vocabulary.create(setId, input);
      this.events.notify(setId);
      void this.settings.update({ lastSetId: setId });
      this.sets.update((list) =>
        (list ?? []).map((set) =>
          set.id === setId ? { ...set, wordCount: set.wordCount + 1 } : set,
        ),
      );
      this.saved.emit(input.term);
      this.toast.success(`«${input.term}» guardada en ${setName}.`);
      if (addAnother) this.resetToken.update((token) => token + 1);
      else this.closed.emit();
    } catch (error) {
      this.saveError.set(toAppError(error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
