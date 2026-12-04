import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { addDays, toLocalDateKey } from '../../../shared/utils/dates';
import { readPref, writePref } from '../../../shared/utils/local-prefs';
import {
  DEFAULT_NEW_WORDS_PREFS,
  FOCUS_DAYS,
  FocusSet,
  NewIntroduced,
  NewWordsPrefs,
  PLAN_MAX_WORDS,
  TodayPlan,
  TriageDecision,
  TriageMap,
  isFocusActive,
  isPlanActive,
  newAllowance,
  pruneTriage,
} from '../domain/planning';

const KEYS = {
  prefs: 'new-words-prefs',
  plan: 'today-plan',
  focus: 'focus-set',
  triage: 'triage',
  introduced: 'new-introduced',
} as const;

/**
 * Tus decisiones sobre qué aprender: plan de hoy, conjunto en enfoque, Bandeja y preferencias de
 * palabras nuevas. Se guardan en este navegador (por usuario): no tocan la base de datos, así que
 * borrarlas nunca afecta tu progreso.
 */
@Injectable({ providedIn: 'root' })
export class PlanningStore {
  private readonly auth = inject(AuthService);

  readonly prefs = signal<NewWordsPrefs>(DEFAULT_NEW_WORDS_PREFS);
  private readonly planValue = signal<TodayPlan | null>(null);
  private readonly focusValue = signal<FocusSet | null>(null);
  readonly triage = signal<TriageMap>({});
  private readonly introduced = signal<NewIntroduced>({ date: '', itemIds: [] });
  /** Cambia cada minuto para que el plan y el enfoque caduquen solos sin recargar. */
  private readonly clock = signal(Date.now());

  readonly today = computed(() => {
    this.clock();
    return toLocalDateKey(new Date());
  });
  readonly plan = computed(() => {
    const plan = this.planValue();
    return isPlanActive(plan, this.today()) ? plan : null;
  });
  readonly planIds = computed(() => this.plan()?.itemIds ?? []);
  readonly focus = computed(() => {
    const focus = this.focusValue();
    return isFocusActive(focus, new Date(this.clock())) ? focus : null;
  });
  /** Nuevas que todavía pueden entrar hoy en el repaso inteligente. */
  readonly allowance = computed(() => newAllowance(this.prefs(), this.introduced(), this.today()));

  constructor() {
    effect(() => {
      const userId = this.auth.userId();
      untracked(() => this.loadFor(userId));
    });
    // Servicio raíz: vive lo mismo que la app, así que el intervalo no necesita limpiarse.
    setInterval(() => this.clock.set(Date.now()), 60_000);
  }

  setPrefs(prefs: NewWordsPrefs): void {
    this.prefs.set(prefs);
    this.save(KEYS.prefs, prefs);
  }

  setPlan(itemIds: readonly string[], label: string): void {
    const ids = [...new Set(itemIds)].slice(0, PLAN_MAX_WORDS);
    const plan: TodayPlan | null = ids.length ? { date: this.today(), itemIds: ids, label } : null;
    this.planValue.set(plan);
    this.save(KEYS.plan, plan);
  }

  clearPlan(): void {
    this.setPlan([], '');
  }

  setFocus(setId: string, setName: string): void {
    const focus: FocusSet = {
      setId,
      setName,
      until: addDays(new Date(), FOCUS_DAYS).toISOString(),
    };
    this.focusValue.set(focus);
    this.save(KEYS.focus, focus);
  }

  clearFocus(): void {
    this.focusValue.set(null);
    this.save(KEYS.focus, null);
  }

  decide(itemId: string, decision: TriageDecision | null): void {
    const next = { ...this.triage() };
    if (decision) next[itemId] = decision;
    else delete next[itemId];
    this.triage.set(next);
    this.save(KEYS.triage, next);
  }

  /** Limpia decisiones de palabras que ya empezaste o borraste. */
  prune(newIds: ReadonlySet<string>): void {
    const pruned = pruneTriage(this.triage(), newIds);
    if (pruned === this.triage()) return;
    this.triage.set(pruned);
    this.save(KEYS.triage, pruned);
  }

  /** Anota que una palabra nueva entró hoy (cuenta para el límite diario). */
  markIntroduced(itemId: string): void {
    const today = this.today();
    const current = this.introduced();
    const ids = current.date === today ? current.itemIds : [];
    if (ids.includes(itemId)) return;
    const next = { date: today, itemIds: [...ids, itemId] };
    this.introduced.set(next);
    this.save(KEYS.introduced, next);
  }

  private loadFor(userId: string | null): void {
    const read = <T>(key: string, fallback: T) =>
      userId ? readPref<T>(`${key}:${userId}`, fallback) : fallback;
    this.prefs.set({ ...DEFAULT_NEW_WORDS_PREFS, ...read<Partial<NewWordsPrefs>>(KEYS.prefs, {}) });
    this.planValue.set(read<TodayPlan | null>(KEYS.plan, null));
    this.focusValue.set(read<FocusSet | null>(KEYS.focus, null));
    this.triage.set(read<TriageMap>(KEYS.triage, {}));
    this.introduced.set(read<NewIntroduced>(KEYS.introduced, { date: '', itemIds: [] }));
  }

  private save<T>(key: string, value: T): void {
    const userId = this.auth.userId();
    if (userId) writePref(`${key}:${userId}`, value);
  }
}
