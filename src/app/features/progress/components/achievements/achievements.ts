import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Achievement } from '../../../home/domain/achievements';

/** Logros: los desbloqueados a color y el resto con su avance. */
@Component({
  selector: 'app-achievements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      margin-bottom: var(--space-4);
    }
    .title {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--font-size-lg);
      font-weight: var(--font-weight-semibold);
    }
    .meta {
      font-size: var(--font-size-sm);
      color: var(--color-text-muted);
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
      gap: var(--space-3);
      list-style: none;
    }
    li {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      padding: var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface-sunken);
      color: var(--color-text-muted);
    }
    li.is-unlocked {
      border-color: color-mix(in srgb, var(--color-warning) 45%, var(--color-border));
      background: linear-gradient(135deg, var(--color-warning-soft), var(--color-surface));
      color: var(--color-text);
    }
    .badge {
      display: grid;
      place-items: center;
      width: 2.25rem;
      height: 2.25rem;
      margin-bottom: var(--space-1);
      border-radius: 50%;
      background: var(--color-surface);
      color: var(--color-text-subtle);
    }
    .is-unlocked .badge {
      background: var(--color-warning);
      color: var(--color-surface);
    }
    strong {
      font-size: var(--font-size-sm);
    }
    .description {
      font-size: var(--font-size-xs);
    }
    .bar {
      height: 4px;
      margin-top: var(--space-1);
      border-radius: var(--radius-full);
      background: var(--color-border);
      overflow: hidden;
    }
    .bar span {
      display: block;
      height: 100%;
      background: var(--color-primary);
    }
  `,
  template: `
    <div class="head">
      <h2 class="title"><app-icon name="star" [size]="20" /> Logros</h2>
      <span class="meta">{{ unlocked() }} de {{ items().length }}</span>
    </div>
    <ul>
      @for (item of items(); track item.id) {
        <li [class.is-unlocked]="item.unlocked">
          <span class="badge" aria-hidden="true">
            <app-icon [name]="item.unlocked ? item.icon : 'lock'" [size]="18" />
          </span>
          <strong>{{ item.title }}</strong>
          <span class="description">{{ item.description }}</span>
          @if (!item.unlocked) {
            <span class="bar" aria-hidden="true"
              ><span [style.width.%]="item.progress"></span
            ></span>
            <span class="sr-only">Bloqueado, {{ item.progress }}% completado</span>
          } @else {
            <span class="sr-only">Desbloqueado</span>
          }
        </li>
      }
    </ul>
  `,
})
export class Achievements {
  readonly items = input.required<readonly Achievement[]>();
  protected readonly unlocked = computed(() => this.items().filter((item) => item.unlocked).length);
}
