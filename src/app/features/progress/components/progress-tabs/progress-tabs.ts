import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';

/** Pestañas de Progreso: el resumen y el detalle por palabra son dos vistas de lo mismo. */
@Component({
  selector: 'app-progress-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, Icon],
  styles: `
    :host {
      display: block;
      margin-bottom: var(--space-6);
    }
    nav ul {
      display: inline-flex;
      gap: var(--space-1);
      padding: var(--space-1);
      border-radius: var(--radius-lg);
      background: var(--color-surface-sunken);
      list-style: none;
    }
    a {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-height: var(--control-height-sm);
      padding: 0 var(--space-4);
      border-radius: var(--radius-md);
      color: var(--color-text-muted);
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-semibold);
      text-decoration: none;
      transition: background var(--duration-fast) var(--ease-out);
    }
    a.is-active {
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.08);
    }
  `,
  template: `
    <nav aria-label="Vistas de progreso">
      <ul>
        <li>
          <a
            routerLink="/progress"
            routerLinkActive="is-active"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: true }"
          >
            <app-icon name="chart" [size]="16" /> Resumen
          </a>
        </li>
        <li>
          <a routerLink="/progress/words" routerLinkActive="is-active" ariaCurrentWhenActive="page">
            <app-icon name="target" [size]="16" /> Por palabra
          </a>
        </li>
      </ul>
    </nav>
  `,
})
export class ProgressTabs {}
