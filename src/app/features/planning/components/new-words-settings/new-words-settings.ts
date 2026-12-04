import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { pluralize } from '../../../../shared/utils/text';
import {
  DAILY_NEW_OPTIONS,
  NEW_WORDS_ORDER_LABELS,
  NewWordsOrder,
  focusDaysLeft,
  forecastDays,
} from '../../domain/planning';
import { PlanningStore } from '../../state/planning.store';

/**
 * Cuántas palabras nuevas entran al día y en qué orden, con el pronóstico de cuándo llegarán las
 * que esperan. Visible en Repasar para que la fila de nuevas nunca sea un misterio.
 */
@Component({
  selector: 'app-new-words-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './new-words-settings.html',
  styleUrl: './new-words-settings.scss',
})
export class NewWordsSettings {
  /** Nuevas en espera (sin contar las que dejaste para más tarde). */
  readonly waiting = input.required<number>();
  /** Nuevas sin revisar en la Bandeja. */
  readonly inbox = input(0);
  /** Nombre del conjunto en enfoque (si se conoce). */
  readonly focusName = input<string | null>(null);

  protected readonly planning = inject(PlanningStore);
  protected readonly dailyOptions = DAILY_NEW_OPTIONS;
  protected readonly orderOptions = Object.entries(NEW_WORDS_ORDER_LABELS) as [
    NewWordsOrder,
    string,
  ][];

  protected readonly summary = computed(() => {
    const waiting = this.waiting();
    if (waiting === 0) return 'No tienes palabras nuevas esperando.';
    const allowance = Math.min(this.planning.allowance(), waiting);
    const days = forecastDays(waiting, this.planning.prefs().dailyNew);
    const today =
      allowance > 0
        ? `hoy entran ${allowance}`
        : `hoy ya entraron tus ${this.planning.prefs().dailyNew}`;
    const when = days <= 1 ? 'todas llegan pronto' : `a tu ritmo, todas en ${days} días`;
    return `${pluralize(waiting, 'nueva esperando', 'nuevas esperando')} · ${today} · ${when}`;
  });

  protected readonly focusLabel = computed(() => {
    const focus = this.planning.focus();
    if (!focus) return null;
    const left = focusDaysLeft(focus, new Date());
    const name = this.focusName() ?? 'Tu conjunto en enfoque';
    return `${name} va primero · ${pluralize(left, 'día', 'días')} más`;
  });

  protected setDaily(dailyNew: number): void {
    this.planning.setPrefs({ ...this.planning.prefs(), dailyNew });
  }

  protected setOrder(event: Event): void {
    const order = (event.target as HTMLSelectElement).value as NewWordsOrder;
    this.planning.setPrefs({ ...this.planning.prefs(), order });
  }
}
