import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { VocabularyAiRepository } from '../../data/vocabulary-ai.repository';
import { VocabularyRepository } from '../../data/vocabulary.repository';
import { mnemonicFromNotes, notesWithMnemonic } from '../../domain/mnemonic-notes';

interface CachedMnemonic {
  readonly text: string;
  readonly saved: boolean;
}

/** Trucos ya vistos en esta visita: volver a una palabra no vuelve a gastar IA. */
@Injectable({ providedIn: 'root' })
export class MnemonicCache {
  private readonly entries = signal<ReadonlyMap<string, CachedMnemonic>>(new Map());
  get(itemId: string): CachedMnemonic | null {
    return this.entries().get(itemId) ?? null;
  }
  set(itemId: string, value: CachedMnemonic): void {
    this.entries.update((map) => new Map(map).set(itemId, value));
  }
}

type Status = 'idle' | 'loading' | 'ready' | 'error';

/**
 * «Truco para recordar»: una asociación divertida creada con IA que une el sonido de la palabra
 * en inglés con su significado. Si ya hay uno guardado en las notas se muestra sin llamar a la IA.
 * Guardarlo es opcional y solo toca las notas de la palabra.
 */
@Component({
  selector: 'app-mnemonic-helper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Icon],
  styleUrl: './mnemonic-helper.scss',
  template: `
    @switch (status()) {
      @case ('idle') {
        <button appButton variant="ghost" size="sm" type="button" class="trigger" (click)="load()">
          <app-icon name="bulb" [size]="16" /> Truco para recordar
        </button>
      }
      @case ('loading') {
        <button appButton variant="ghost" size="sm" type="button" class="trigger" loading disabled>
          Pensando un truco…
        </button>
      }
      @case ('error') {
        <p class="box is-error" role="alert">
          <app-icon name="alert" [size]="18" />
          <span>{{ error() }}</span>
          <button type="button" class="link" (click)="load(true)">Reintentar</button>
        </p>
      }
      @case ('ready') {
        <div class="box" role="status">
          <p class="title"><app-icon name="bulb" [size]="16" /> Truco para recordar</p>
          <p class="text" lang="es">{{ text() }}</p>
          <div class="actions">
            @if (saved()) {
              <span class="saved"><app-icon name="check" [size]="16" /> Guardado en las notas</span>
            } @else {
              <button
                appButton
                size="sm"
                type="button"
                [loading]="saving()"
                [disabled]="saving()"
                (click)="save()"
              >
                Guardar en las notas
              </button>
            }
            <button appButton variant="ghost" size="sm" type="button" (click)="load(true)">
              Otro truco
            </button>
          </div>
          @if (saveError(); as message) {
            <p class="save-error">{{ message }}</p>
          }
        </div>
      }
    }
  `,
})
export class MnemonicHelper {
  readonly itemId = input.required<string>();
  readonly term = input.required<string>();
  readonly translation = input.required<string>();
  readonly setId = input<string | null>(null);

  private readonly ai = inject(VocabularyAiRepository);
  private readonly vocabulary = inject(VocabularyRepository);
  private readonly cache = inject(MnemonicCache);

  protected readonly status = signal<Status>('idle');
  protected readonly text = signal('');
  protected readonly saved = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  private readonly cached = computed(() => this.cache.get(this.itemId()));

  constructor() {
    // Si esta palabra ya tuvo un truco en esta visita, se muestra directamente.
    effect(() => {
      const cached = this.cached();
      untracked(() => {
        if (cached) this.show(cached.text, cached.saved);
        else this.status.set('idle');
      });
    });
  }

  /** `fresh`: pedir uno nuevo a la IA aunque ya haya uno guardado. */
  async load(fresh = false): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    this.saveError.set(null);
    const itemId = this.itemId();
    try {
      if (!fresh) {
        const stored = mnemonicFromNotes(await this.vocabulary.getNotes(itemId));
        if (stored) return this.remember(itemId, stored, true);
      }
      const text = await this.ai.mnemonic(this.term(), this.translation().trim(), this.setId());
      this.remember(itemId, text, false);
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.saveError.set(null);
    const itemId = this.itemId();
    try {
      const notes = notesWithMnemonic(await this.vocabulary.getNotes(itemId), this.text());
      if (notes === null) {
        this.saveError.set(
          'Las notas de esta palabra están llenas: acórtalas para guardar el truco.',
        );
        return;
      }
      await this.vocabulary.updateNotes(itemId, notes);
      this.remember(itemId, this.text(), true);
    } catch (error) {
      this.saveError.set(toAppError(error).message);
    } finally {
      this.saving.set(false);
    }
  }

  private remember(itemId: string, text: string, saved: boolean): void {
    this.cache.set(itemId, { text, saved });
    if (itemId === this.itemId()) this.show(text, saved);
  }

  private show(text: string, saved: boolean): void {
    this.text.set(text);
    this.saved.set(saved);
    this.status.set('ready');
  }
}
