/** Ajustes del usuario guardados en la tabla user_settings (nada se guarda en el navegador). */
export type ThemeChoice = 'light' | 'dark';
export type NewWordsOrderSetting = 'mixed' | 'oldest' | 'newest' | 'random';
export type GameId = 'hangman' | 'rain' | 'true-false' | 'match';

export interface UserSettings {
  readonly theme: ThemeChoice | null;
  readonly dailyGoal: number | null;
  readonly newWordsOrder: NewWordsOrderSetting;
  readonly dailyNew: number;
  readonly lastSetId: string | null;
  readonly focusSetId: string | null;
  readonly focusUntil: string | null;
  /** Día local (YYYY-MM-DD) del plan. */
  readonly planDate: string | null;
  readonly planItemIds: readonly string[];
  readonly planLabel: string | null;
  readonly gameRecords: Readonly<Partial<Record<GameId, number>>>;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: null,
  dailyGoal: null,
  newWordsOrder: 'mixed',
  dailyNew: 15,
  lastSetId: null,
  focusSetId: null,
  focusUntil: null,
  planDate: null,
  planItemIds: [],
  planLabel: null,
  gameRecords: {},
};
