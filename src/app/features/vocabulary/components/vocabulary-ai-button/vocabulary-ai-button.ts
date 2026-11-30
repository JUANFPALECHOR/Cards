import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  booleanAttribute,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { VocabularyAiRepository, VocabularySuggestion } from '../../data/vocabulary-ai.repository';

const normalize = (term: string) => term.trim().replace(/\s+/g, ' ');

/**
 * «Completar con IA»: pide sugerencias solo al pulsarlo y las entrega al formulario, que decide
 * qué hacer con ellas. No guarda nada.
 */
@Component({
  selector: 'app-vocabulary-ai-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Icon],
  styleUrl: './vocabulary-ai-button.scss',
  template: `
    <button
      appButton
      variant="secondary"
      type="button"
      class="ai-button"
      [loading]="loading()"
      [disabled]="loading() || disabled() || !term().trim()"
      (click)="complete()"
    >
      @if (!loading()) {
        <app-icon name="sparkles" [size]="18" />
      }
      {{ loading() ? 'Completando…' : 'Completar con IA' }}
    </button>

    @if (error(); as message) {
      <p class="ai-error" role="alert">{{ message }}</p>
    }
    <div aria-live="polite">
      @if (done()) {
        <p class="ai-done">
          <span>Campos completados. Revísalos antes de guardar.</span>
          @if (canUndo()) {
            <button type="button" class="ai-undo" (click)="undo()">Deshacer</button>
          }
        </p>
      }
      @for (notice of notices(); track notice) {
        <p class="ai-notice"><app-icon name="info" [size]="16" /> {{ notice }}</p>
      }
    </div>
  `,
})
export class VocabularyAiButton {
  readonly term = input.required<string>();
  readonly setId = input<string | null>(null);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly canUndo = input(false, { transform: booleanAttribute });
  /** Cambia cuando el formulario se reinicia: descarta mensajes y respuestas en curso. */
  readonly session = input(0);

  readonly suggested = output<VocabularySuggestion>();
  readonly undone = output<void>();

  private readonly repository = inject(VocabularyAiRepository);

  protected readonly loading = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notices = signal<readonly string[]>([]);
  private request = 0;

  constructor() {
    effect(() => {
      this.session();
      untracked(() => {
        this.request++;
        this.loading.set(false);
        this.clearMessages();
      });
    });
    inject(DestroyRef).onDestroy(() => this.request++);
  }

  protected async complete(): Promise<void> {
    const term = normalize(this.term());
    // La bandera evita una segunda solicitud aunque el botón aún no se haya repintado.
    if (!term || this.loading()) return;
    const request = ++this.request;
    this.loading.set(true);
    this.clearMessages();
    try {
      const suggestion = await this.repository.complete(term, this.setId());
      if (request !== this.request) return;
      if (normalize(this.term()) !== term) {
        this.error.set('Cambiaste la palabra mientras se completaba. Pulsa de nuevo.');
        return;
      }
      this.suggested.emit(suggestion);
      this.done.set(true);
      this.notices.set(
        [
          suggestion.warning,
          suggestion.pronunciation
            ? null
            : 'No se obtuvo una pronunciación válida; puedes escribirla tú.',
        ].filter((notice) => notice !== null),
      );
    } catch (error) {
      if (request === this.request) this.error.set(toAppError(error).message);
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  protected undo(): void {
    this.clearMessages();
    this.undone.emit();
  }

  private clearMessages(): void {
    this.done.set(false);
    this.error.set(null);
    this.notices.set([]);
  }
}
