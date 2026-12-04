import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { UserSettingsStore } from '../settings/user-settings.store';

export type Theme = 'light' | 'dark';

const BROWSER_BAR_COLOR: Record<Theme, string> = {
  light: '#f6f6fb',
  dark: '#101120',
};

/**
 * Tema claro/oscuro. Sin elección sigue al sistema operativo; la elección del usuario se guarda en
 * su cuenta (user_settings), no en el navegador. Sin sesión, la elección dura solo la visita.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly settings = inject(UserSettingsStore);
  private readonly darkQuery = this.document.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)',
  );

  /** Elección hecha en esta visita (cubre el tiempo antes de cargar los ajustes y sin sesión). */
  private readonly chosen = signal<Theme | null>(null);
  private readonly systemPrefersDark = signal(this.darkQuery?.matches ?? false);

  readonly theme = computed<Theme>(
    () => this.chosen() ?? this.settings.theme() ?? (this.systemPrefersDark() ? 'dark' : 'light'),
  );

  constructor() {
    // Servicio raíz: vive lo mismo que la aplicación, no requiere limpieza del listener.
    this.darkQuery?.addEventListener('change', (event) =>
      this.systemPrefersDark.set(event.matches),
    );
    // Al cambiar de usuario manda lo guardado en su cuenta.
    effect(() => {
      this.settings.loaded();
      this.chosen.set(null);
    });
    effect(() => this.apply(this.theme()));
  }

  toggle(): void {
    this.setTheme(this.theme() === 'dark' ? 'light' : 'dark');
  }

  setTheme(theme: Theme): void {
    this.chosen.set(theme);
    void this.settings.update({ theme });
  }

  private apply(theme: Theme): void {
    this.document.documentElement.setAttribute('data-theme', theme);
    this.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', BROWSER_BAR_COLOR[theme]);
  }
}
