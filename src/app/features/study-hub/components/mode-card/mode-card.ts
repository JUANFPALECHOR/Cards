import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon, IconName } from '../../../../shared/ui/atoms/icon/icon';

export interface StudyMode {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: IconName;
  readonly link: readonly string[] | string;
  readonly queryParams: Record<string, string> | null;
  /** Motivo por el que no se puede usar con la selección actual (null = disponible). */
  readonly disabledReason: string | null;
  readonly badge: string | null;
  readonly tone: 'primary' | 'danger' | 'info' | 'accent' | 'success';
}

/** Tarjeta de un modo de estudio. Si no está disponible, explica por qué en vez de ocultarse. */
@Component({
  selector: 'app-mode-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './mode-card.html',
  styleUrl: './mode-card.scss',
})
export class ModeCard {
  readonly mode = input.required<StudyMode>();
  readonly featured = input(false, { transform: booleanAttribute });
}
