import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Icon, IconName } from '../../../../shared/ui/atoms/icon/icon';
import { StudyMode } from '../mode-card/mode-card';

interface GameLook {
  readonly icon: IconName;
  /** Texto de la tarjeta (más corto y directo que la descripción general del modo). */
  readonly text: string;
}

const LOOKS: Readonly<Record<string, GameLook>> = {
  match: {
    icon: 'link',
    text: 'Une cada palabra con su traducción antes de que se acabe el tiempo.',
  },
  hangman: { icon: 'gallows', text: 'Adivina la palabra letra por letra.' },
  rain: { icon: 'cloud', text: 'Escribe la traducción antes de que la palabra toque el suelo.' },
  'true-false': {
    icon: 'check-circle',
    text: '¿Es la traducción correcta? Responde lo más rápido posible.',
  },
};

/**
 * Juegos rápidos: el primero (Emparejar) va destacado en grande y los demás en tarjetas altas,
 * cada uno con su ilustración. Un juego sin palabras suficientes se muestra apagado con el motivo.
 */
@Component({
  selector: 'app-quick-games',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, Icon],
  templateUrl: './quick-games.html',
  styleUrl: './quick-games.scss',
})
export class QuickGames {
  readonly games = input.required<readonly StudyMode[]>();

  /** Fichas que caen en la ilustración de Lluvia de palabras. */
  protected readonly tiles = [
    { letter: 'W', x: 58, y: 50, r: -10 },
    { letter: 'O', x: 132, y: 70, r: 8 },
    { letter: 'R', x: 78, y: 112, r: -6 },
    { letter: 'D', x: 142, y: 134, r: 10 },
  ];

  protected readonly featured = computed(() => this.games()[0] ?? null);
  protected readonly others = computed(() => this.games().slice(1));

  protected look(game: StudyMode): GameLook {
    return LOOKS[game.id] ?? { icon: game.icon, text: game.description };
  }
}
