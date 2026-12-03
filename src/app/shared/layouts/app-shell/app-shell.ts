import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { toAppError } from '../../../core/supabase/app-error';
import { ToastService } from '../../../core/feedback/toast.service';
import { NavItem } from '../../ui/organisms/nav-item';
import { Topbar } from '../../ui/organisms/topbar/topbar';
import { MobileNav } from '../../ui/organisms/mobile-nav/mobile-nav';
import { ToastRegion } from '../../ui/organisms/toast-region/toast-region';
import { ConfirmDialog } from '../../ui/organisms/confirm-dialog/confirm-dialog';
// Búsqueda y «+ Palabra» se cargan en diferido (@defer): no engordan el arranque de la app.
import { CommandPalette } from '../../../features/search/command-palette/command-palette';
import type { CommandPalette as PaletteApi } from '../../../features/search/command-palette/command-palette';
import { QuickAddWord } from '../../../features/vocabulary/components/quick-add-word/quick-add-word';

/**
 * Cuatro destinos: Inicio (qué hago hoy), Estudiar (todos los modos), Mis palabras (gestionar
 * vocabulario) y Progreso (todas las estadísticas). Repasar y Emparejar viven dentro de Estudiar.
 */
export const MAIN_NAV: readonly NavItem[] = [
  { label: 'Inicio', path: '/inicio', icon: 'home' },
  { label: 'Estudiar', path: '/estudiar', icon: 'play' },
  { label: 'Mis palabras', path: '/sets', icon: 'stack' },
  { label: 'Progreso', path: '/progress', icon: 'chart' },
];

/** Estructura común: topbar, contenido, navegación móvil y capas globales (toasts, diálogo). */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    Topbar,
    MobileNav,
    ToastRegion,
    ConfirmDialog,
    CommandPalette,
    QuickAddWord,
  ],
  styleUrl: './app-shell.scss',
  template: `
    <a class="skip-link" href="#main" (click)="skipToContent($event)">Saltar al contenido</a>
    <app-topbar
      [items]="navItems()"
      [email]="auth.email()"
      homePath="/inicio"
      (signOutRequested)="signOut()"
      (searchRequested)="openSearch()"
    />
    <main #main id="main" class="container" tabindex="-1">
      <router-outlet />
    </main>
    @if (signedIn()) {
      <app-mobile-nav [items]="nav" />
      @defer (on idle) {
        <app-quick-add-word />
        <app-command-palette #palette />
      }
    }
    <app-toast-region />
    <app-confirm-dialog />
  `,
})
export class AppShell {
  protected readonly nav = MAIN_NAV;
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly palette = viewChild<PaletteApi>('palette');

  protected readonly signedIn = computed(() => this.auth.status() === 'signed-in');
  protected readonly navItems = computed(() => (this.signedIn() ? this.nav : []));

  constructor() {
    // Si la sesión termina fuera de este flujo (otra pestaña, token revocado), se vuelve al acceso.
    let wasSignedIn = false;
    effect(() => {
      const signedIn = this.signedIn();
      untracked(() => {
        if (wasSignedIn && !signedIn) void this.router.navigate(['/login']);
        wasSignedIn = signedIn;
      });
    });
  }

  protected async signOut(): Promise<void> {
    try {
      await this.auth.signOut();
    } catch (error) {
      this.toasts.error(toAppError(error).message);
    }
  }

  protected openSearch(): void {
    this.palette()?.show();
  }

  /** Con <base href="/">, un enlace "#main" navegaría a la raíz: se enfoca el contenido a mano. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
