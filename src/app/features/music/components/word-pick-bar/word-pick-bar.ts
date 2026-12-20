import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';

/** Barra de «Guardar palabras»: muestra lo elegido en la letra y el botón para guardarlo. */
@Component({
  selector: 'app-word-pick-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Icon],
  template: `
    @if (term()) {
      <p class="picked" aria-live="polite">
        <strong lang="en">{{ term() }}</strong>
        @if (known()) {
          <span class="known"><app-icon name="check" [size]="14" /> Ya la tienes</span>
        }
      </p>
      <div class="buttons">
        <button appButton size="sm" type="button" (click)="save.emit()">
          <app-icon name="plus" [size]="16" /> Guardar
        </button>
        <button class="clear" type="button" aria-label="Quitar la selección" (click)="clear.emit()">
          <app-icon name="close" [size]="16" />
        </button>
      </div>
    } @else {
      <p class="hint">
        <app-icon name="bulb" [size]="16" /> Toca una palabra para guardarla. Toca otra de la misma
        línea para guardar una expresión.
      </p>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      min-height: 3.25rem;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-lg);
      background: var(--color-primary-soft);
      color: var(--color-on-primary-soft);
    }
    p {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      min-width: 0;
    }
    .picked strong {
      font-size: var(--font-size-lg);
      overflow-wrap: anywhere;
    }
    .hint {
      font-size: var(--font-size-sm);
    }
    .known {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: var(--font-size-xs);
      color: var(--color-success);
    }
    .buttons {
      display: flex;
      align-items: center;
      gap: var(--space-1);
    }
    .clear {
      display: grid;
      place-items: center;
      width: var(--control-height-sm);
      height: var(--control-height-sm);
      border: 0;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
    }
  `,
})
export class WordPickBar {
  readonly term = input('');
  readonly known = input(false);
  readonly save = output<void>();
  readonly clear = output<void>();
}
