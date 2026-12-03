import { IconName } from '../../../shared/ui/atoms/icon/icon';
import { pluralize } from '../../../shared/utils/text';
import { LearningOverview } from '../../spaced-repetition/data/learning.repository';

/** Siguiente acción recomendada al usuario según el estado real de su vocabulario. */
export interface NextStep {
  readonly kind: 'add-words' | 'due' | 'difficult' | 'new' | 'play' | 'done';
  readonly title: string;
  readonly description: string;
  readonly action: string;
  readonly link: string;
  readonly queryParams: Record<string, string> | null;
  readonly icon: IconName;
}

/** Con menos palabras que esto, lo más útil es seguir agregando vocabulario. */
export const MIN_WORDS_TO_PLAY = 6;

/**
 * Prioridad: lo que toca repasar (si no, se olvida) → lo que más cuesta → lo nuevo → seguir
 * practicando por diversión. `after` evita recomendar justo lo que se acaba de terminar
 * cuando ya no queda nada de eso.
 */
export function recommendNextStep(
  overview: LearningOverview,
  after: NextStep['kind'] | null = null,
): NextStep {
  const total = Object.values(overview.counts).reduce((sum, value) => sum + value, 0);
  const { dueNow, counts } = overview;

  if (total === 0) {
    return {
      kind: 'add-words',
      title: 'Agrega tus primeras palabras',
      description: 'Crea un conjunto y agrega vocabulario para empezar a estudiar.',
      action: 'Ir a mis palabras',
      link: '/sets',
      queryParams: null,
      icon: 'plus',
    };
  }
  if (dueNow > 0) {
    return {
      kind: 'due',
      title: `${pluralize(dueNow, 'palabra pendiente', 'palabras pendientes')} de repaso`,
      description: 'Es el mejor momento para repasarlas: así no se te olvidan.',
      action: 'Repasar ahora',
      link: '/review',
      queryParams: null,
      icon: 'repeat',
    };
  }
  if (counts.difficult > 0 && after !== 'difficult') {
    return {
      kind: 'difficult',
      title: `${pluralize(counts.difficult, 'palabra difícil', 'palabras difíciles')}`,
      description: 'Practícalas un poco más hasta que dejen de costarte.',
      action: 'Practicar mis dificultades',
      link: '/review',
      queryParams: { mode: 'difficult' },
      icon: 'target',
    };
  }
  if (counts.new > 0 && after !== 'new') {
    return {
      kind: 'new',
      title: `${pluralize(counts.new, 'palabra nueva', 'palabras nuevas')} por empezar`,
      description: 'El repaso inteligente las va introduciendo poco a poco.',
      action: 'Empezar a aprenderlas',
      link: '/review',
      queryParams: null,
      icon: 'sparkles',
    };
  }
  if (total < MIN_WORDS_TO_PLAY) {
    return {
      kind: 'add-words',
      title: '¡Estás al día!',
      description: 'Agrega más palabras para tener más que practicar.',
      action: 'Agregar palabras',
      link: '/sets',
      queryParams: null,
      icon: 'plus',
    };
  }
  if (after !== 'play') {
    return {
      kind: 'play',
      title: '¡Estás al día!',
      description: 'Juega una partida rápida de Emparejar para reforzar lo que ya sabes.',
      action: 'Jugar a Emparejar',
      link: '/estudiar/emparejar',
      queryParams: null,
      icon: 'bolt',
    };
  }
  return {
    kind: 'done',
    title: '¡Todo listo por hoy!',
    description: 'Vuelve más tarde: tus próximos repasos aparecerán solos.',
    action: 'Ver mi progreso',
    link: '/progress',
    queryParams: null,
    icon: 'chart',
  };
}
