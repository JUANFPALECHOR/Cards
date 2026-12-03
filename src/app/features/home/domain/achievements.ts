import { IconName } from '../../../shared/ui/atoms/icon/icon';

export interface AchievementInput {
  readonly learned: number;
  /** Casi aprendidas + aprendidas. */
  readonly mastered: number;
  readonly totalWords: number;
  readonly totalAnswers: number;
  readonly streak: number;
}

export interface Achievement {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: IconName;
  readonly unlocked: boolean;
  /** 0–100: cuánto falta para desbloquearlo. */
  readonly progress: number;
}

interface Definition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: IconName;
  readonly metric: keyof AchievementInput;
  readonly target: number;
}

/** Logros sencillos calculados con datos reales; no se guardan en ningún sitio. */
const DEFINITIONS: readonly Definition[] = [
  {
    id: 'words-10',
    title: 'Primeras 10',
    description: 'Agrega 10 palabras',
    icon: 'book',
    metric: 'totalWords',
    target: 10,
  },
  {
    id: 'answers-100',
    title: '100 respuestas',
    description: 'Responde 100 tarjetas o preguntas',
    icon: 'target',
    metric: 'totalAnswers',
    target: 100,
  },
  {
    id: 'streak-3',
    title: 'Constancia',
    description: 'Estudia 3 días seguidos',
    icon: 'flame',
    metric: 'streak',
    target: 3,
  },
  {
    id: 'streak-7',
    title: 'Una semana',
    description: 'Estudia 7 días seguidos',
    icon: 'flame',
    metric: 'streak',
    target: 7,
  },
  {
    id: 'mastered-10',
    title: 'Buen comienzo',
    description: 'Casi aprende 10 palabras',
    icon: 'star',
    metric: 'mastered',
    target: 10,
  },
  {
    id: 'learned-25',
    title: 'Memoria sólida',
    description: 'Aprende 25 palabras',
    icon: 'check-circle',
    metric: 'learned',
    target: 25,
  },
  {
    id: 'learned-100',
    title: 'Centenario',
    description: 'Aprende 100 palabras',
    icon: 'sparkles',
    metric: 'learned',
    target: 100,
  },
  {
    id: 'streak-30',
    title: 'Imparable',
    description: 'Estudia 30 días seguidos',
    icon: 'bolt',
    metric: 'streak',
    target: 30,
  },
];

export function computeAchievements(input: AchievementInput): Achievement[] {
  return DEFINITIONS.map((definition) => {
    const value = input[definition.metric];
    return {
      id: definition.id,
      title: definition.title,
      description: definition.description,
      icon: definition.icon,
      unlocked: value >= definition.target,
      progress: Math.min(100, Math.round((value / definition.target) * 100)),
    };
  });
}
