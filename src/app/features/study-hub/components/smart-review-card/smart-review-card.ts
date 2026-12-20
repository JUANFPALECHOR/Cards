import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { pluralize } from '../../../../shared/utils/text';

const RING_RADIUS = 46;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * Lo recomendado: Repaso inteligente (con un anillo de lo que toca hoy) y, al lado, Mis
 * dificultades. Ambos usan todo el vocabulario: el algoritmo decide qué sale.
 */
@Component({
  selector: 'app-smart-review-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './smart-review-card.html',
  styleUrl: './smart-review-card.scss',
})
export class SmartReviewCard {
  readonly due = input(0);
  readonly fresh = input(0);
  readonly total = input(0);
  readonly difficult = input(0);

  protected readonly ringLength = RING_LENGTH;
  protected readonly ringRadius = RING_RADIUS;

  /** El número del anillo: pendientes; si no hay, nuevas; si tampoco, al día. */
  protected readonly ring = computed(() => {
    const due = this.due();
    const fresh = this.fresh();
    const total = Math.max(1, this.total());
    if (due > 0) {
      return { value: due, label: due === 1 ? 'pendiente' : 'pendientes', share: due / total };
    }
    if (fresh > 0) {
      return { value: fresh, label: fresh === 1 ? 'nueva' : 'nuevas', share: fresh / total };
    }
    return { value: 0, label: 'al día', share: 1 };
  });

  protected readonly dash = computed(() => {
    // Siempre se ve un trozo del anillo, aunque sea poco.
    const share = Math.min(1, Math.max(0.06, this.ring().share));
    return `${share * RING_LENGTH} ${RING_LENGTH}`;
  });

  protected readonly difficultLabel = computed(() =>
    pluralize(this.difficult(), 'difícil', 'difíciles'),
  );
}
