import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { ToastService } from '../feedback/toast.service';
import { toAppError } from '../supabase/app-error';
import { DEFAULT_USER_SETTINGS, GameId, UserSettings } from './user-settings';
import { UserSettingsRepository } from './user-settings.repository';

/**
 * Ajustes del usuario en memoria, sincronizados con la base de datos. Se cargan al iniciar sesión;
 * cada cambio se aplica al momento en pantalla y se guarda en user_settings.
 */
@Injectable({ providedIn: 'root' })
export class UserSettingsStore {
  private readonly auth = inject(AuthService);
  private readonly repository = inject(UserSettingsRepository);
  private readonly toast = inject(ToastService);

  private readonly value = signal<UserSettings>(DEFAULT_USER_SETTINGS);
  /** true cuando ya se leyeron los ajustes del usuario actual. */
  readonly loaded = signal(false);
  readonly settings = this.value.asReadonly();

  readonly theme = computed(() => this.value().theme);
  readonly gameRecords = computed(() => this.value().gameRecords);

  private request = 0;
  private saving: Promise<void> = Promise.resolve();

  constructor() {
    effect(() => {
      const userId = this.auth.userId();
      untracked(() => void this.load(userId));
    });
  }

  /** Cambia los campos indicados y los guarda (en orden, sin pisarse). */
  update(patch: Partial<UserSettings>): Promise<void> {
    this.value.update((current) => ({ ...current, ...patch }));
    if (!this.auth.userId()) return Promise.resolve();
    this.saving = this.saving.then(() =>
      this.repository.save(patch).catch((error: unknown) => {
        this.toast.error(`No se pudo guardar el ajuste. ${toAppError(error).message}`);
      }),
    );
    return this.saving;
  }

  bestScore(game: GameId): number {
    return this.value().gameRecords[game] ?? 0;
  }

  /** Registra una partida: si supera el récord, lo guarda. */
  recordGame(game: GameId, score: number): { best: number; isNew: boolean } {
    const previous = this.bestScore(game);
    if (score <= previous) return { best: previous, isNew: false };
    void this.update({ gameRecords: { ...this.value().gameRecords, [game]: score } });
    return { best: score, isNew: true };
  }

  private async load(userId: string | null): Promise<void> {
    const request = ++this.request;
    this.loaded.set(false);
    this.value.set(DEFAULT_USER_SETTINGS);
    if (!userId) return;
    try {
      const settings = await this.repository.load();
      if (request !== this.request) return;
      this.value.set(settings);
    } catch {
      // Sin ajustes se usan los valores por defecto; la app sigue funcionando.
    } finally {
      if (request === this.request) this.loaded.set(true);
    }
  }
}
