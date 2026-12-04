/**
 * Planificación de las palabras nuevas: en qué orden entran, cuáles eliges para hoy, qué conjunto
 * va primero esta semana y qué decidiste en la Bandeja. Todo puro: sin Angular ni almacenamiento.
 */

/** Orden de las palabras nuevas cuando no hay nada elegido. */
export type NewWordsOrder = 'mixed' | 'oldest' | 'newest' | 'random';

export const NEW_WORDS_ORDER_LABELS: Record<NewWordsOrder, string> = {
  mixed: 'Mezcladas por conjunto',
  oldest: 'Las más antiguas primero',
  newest: 'Las más recientes primero',
  random: 'Al azar',
};

export const DAILY_NEW_OPTIONS = [5, 10, 15, 20, 30] as const;

export interface NewWordsPrefs {
  readonly order: NewWordsOrder;
  /** Palabras nuevas que entran como máximo cada día en el repaso inteligente. */
  readonly dailyNew: number;
}

export const DEFAULT_NEW_WORDS_PREFS: NewWordsPrefs = { order: 'mixed', dailyNew: 15 };

/** Decisión de la Bandeja: aprender ya o dejarla para más tarde. */
export type TriageDecision = 'now' | 'later';
export type TriageMap = Readonly<Record<string, TriageDecision>>;

/** Palabras elegidas para hoy. Caduca sola al cambiar de día. */
export interface TodayPlan {
  /** Día local (YYYY-MM-DD) en que se creó. */
  readonly date: string;
  readonly itemIds: readonly string[];
  /** Cómo se armó: «Elegidas por ti», «Viajes», «Sorpresa»… */
  readonly label: string;
}

export const PLAN_MAX_WORDS = 30;
export const SURPRISE_WORDS = 8;
/** Pendientes más urgentes que se repasan antes de las palabras del plan (calentamiento). */
export const PLAN_WARM_UP = 5;

/** Conjunto prioritario durante unos días: sus palabras nuevas entran primero. */
export interface FocusSet {
  readonly setId: string;
  readonly setName: string;
  /** ISO: hasta cuándo dura el enfoque. */
  readonly until: string;
}

export const FOCUS_DAYS = 7;

/** Palabras nuevas introducidas hoy (para respetar el límite diario). */
export interface NewIntroduced {
  readonly date: string;
  readonly itemIds: readonly string[];
}

/** Lo mínimo que necesita el planificador de cada palabra nueva. */
export interface PlannableWord {
  readonly itemId: string;
  readonly setId: string;
}

export interface OrderContext {
  readonly prefs: NewWordsPrefs;
  readonly triage: TriageMap;
  readonly focusSetId: string | null;
  /** Palabras del plan de hoy (van primero, en su orden). */
  readonly planIds: readonly string[];
  /** Para el orden al azar: misma semilla, mismo orden durante el día. */
  readonly seed: string;
}

/**
 * Ordena las palabras nuevas (recibidas de la más antigua a la más reciente):
 *   1. las del plan de hoy, 2. las marcadas «Aprender ya» en la Bandeja,
 *   3. las del conjunto en enfoque y 4. el resto según la preferencia de orden.
 * Las marcadas «Más tarde» se quedan fuera, salvo que estén en el plan.
 */
export function orderNewWords<T extends PlannableWord>(
  words: readonly T[],
  context: OrderContext,
): T[] {
  const plan = new Set(context.planIds);
  const planned = context.planIds
    .map((id) => words.find((word) => word.itemId === id))
    .filter((word): word is T => word !== undefined);
  const rest = words.filter(
    (word) => !plan.has(word.itemId) && context.triage[word.itemId] !== 'later',
  );
  const now = rest.filter((word) => context.triage[word.itemId] === 'now');
  const focus = rest.filter(
    (word) => context.triage[word.itemId] !== 'now' && word.setId === context.focusSetId,
  );
  const others = rest.filter(
    (word) => context.triage[word.itemId] !== 'now' && word.setId !== context.focusSetId,
  );
  return [
    ...planned,
    ...arrange(now, context),
    ...arrange(focus, context),
    ...arrange(others, context),
  ];
}

function arrange<T extends PlannableWord>(words: readonly T[], context: OrderContext): T[] {
  switch (context.prefs.order) {
    case 'oldest':
      return [...words];
    case 'newest':
      return [...words].reverse();
    case 'random':
      return seededShuffle(words, context.seed);
    case 'mixed':
      return roundRobin(words);
  }
}

/** Una de cada conjunto por turnos: un conjunto nuevo nunca queda detrás de todos los viejos. */
export function roundRobin<T extends PlannableWord>(words: readonly T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const word of words) {
    const group = groups.get(word.setId);
    if (group) group.push(word);
    else groups.set(word.setId, [word]);
  }
  const queues = [...groups.values()];
  const result: T[] = [];
  for (let round = 0; result.length < words.length; round++) {
    for (const queue of queues) {
      if (round < queue.length) result.push(queue[round]);
    }
  }
  return result;
}

/** Barajado determinista (mismo resultado con la misma semilla). */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  const random = () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** ¿Cuántas nuevas pueden entrar todavía hoy? */
export function newAllowance(
  prefs: NewWordsPrefs,
  introduced: NewIntroduced,
  today: string,
): number {
  const used = introduced.date === today ? introduced.itemIds.length : 0;
  return Math.max(0, prefs.dailyNew - used);
}

/** Días que tardarán en entrar las palabras en espera a tu ritmo diario. */
export function forecastDays(waiting: number, dailyNew: number): number {
  if (waiting <= 0) return 0;
  return Math.ceil(waiting / Math.max(1, dailyNew));
}

export function isPlanActive(plan: TodayPlan | null, today: string): plan is TodayPlan {
  return plan !== null && plan.date === today && plan.itemIds.length > 0;
}

export function isFocusActive(focus: FocusSet | null, now: Date): focus is FocusSet {
  return focus !== null && new Date(focus.until).getTime() > now.getTime();
}

export function focusDaysLeft(focus: FocusSet, now: Date): number {
  return Math.max(0, Math.ceil((new Date(focus.until).getTime() - now.getTime()) / 86_400_000));
}

/** Palabras para «Sorpréndeme»: nuevas y en aprendizaje, repartidas entre conjuntos. */
export function surprisePick<T extends PlannableWord & { readonly isNew: boolean }>(
  words: readonly T[],
  count: number,
  seed: string,
): T[] {
  const fresh = roundRobin(
    seededShuffle(
      words.filter((word) => word.isNew),
      seed,
    ),
  );
  const started = seededShuffle(
    words.filter((word) => !word.isNew),
    seed,
  );
  // Mitad nuevas y mitad en marcha; si falta de un tipo, se completa con el otro.
  const half = Math.ceil(count / 2);
  const picked = [
    ...fresh.slice(0, half),
    ...started.slice(0, count - Math.min(half, fresh.length)),
  ];
  if (picked.length < count) picked.push(...fresh.slice(half, half + count - picked.length));
  return picked.slice(0, count);
}

/** Palabras que esperan en la Bandeja: nuevas y sin decisión. */
export function inboxOf<T extends PlannableWord>(newWords: readonly T[], triage: TriageMap): T[] {
  return newWords.filter((word) => triage[word.itemId] === undefined);
}

/** Quita decisiones de palabras que ya no son nuevas (o se borraron). */
export function pruneTriage(triage: TriageMap, newIds: ReadonlySet<string>): TriageMap {
  const entries = Object.entries(triage).filter(([id]) => newIds.has(id));
  return entries.length === Object.keys(triage).length ? triage : Object.fromEntries(entries);
}

/** Palabra con su estado, tal como la ve el planificador en Inicio y en la Bandeja. */
export interface PlanCandidate extends PlannableWord {
  readonly status: 'new' | 'learning' | 'difficult' | 'provisional' | 'learned';
}

const SET_PLAN_PRIORITY: Record<PlanCandidate['status'], number> = {
  difficult: 0,
  learning: 1,
  new: 2,
  provisional: 3,
  learned: 4,
};

/** Plan con un conjunto: lo que más falta primero (difíciles, en aprendizaje y nuevas). */
export function planFromSet<T extends PlanCandidate>(
  words: readonly T[],
  setId: string,
  max: number,
): T[] {
  return words
    .filter((word) => word.setId === setId && word.status !== 'learned')
    .map((word, index) => ({ word, index }))
    .sort(
      (a, b) =>
        SET_PLAN_PRIORITY[a.word.status] - SET_PLAN_PRIORITY[b.word.status] || a.index - b.index,
    )
    .slice(0, max)
    .map(({ word }) => word);
}
