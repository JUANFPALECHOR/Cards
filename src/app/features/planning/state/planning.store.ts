import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/feedback/toast.service';
import { UserSettingsStore } from '../../../core/settings/user-settings.store';
import { toAppError } from '../../../core/supabase/app-error';
import { addDays, startOfLocalDay, toLocalDateKey } from '../../../shared/utils/dates';
import { PlanningRepository } from '../data/planning.repository';
import {
  FOCUS_DAYS,
  FocusSet,
  NewWordsPrefs,
  PLAN_MAX_WORDS,
  TodayPlan,
  TriageDecision,
  TriageMap,
  isFocusActive,
  isPlanActive,
} from '../domain/planning';

/**
 * Tus decisiones sobre qué aprender: plan de hoy, conjunto en enfoque, Bandeja y ritmo de palabras
 * nuevas. Todo vive en la base de datos (user_settings y vocabulary_items.inbox_decision), así que
 * es igual en cualquier dispositivo.
 */
@Injectable({ providedIn: 'root' })
export class PlanningStore {
  private readonly auth = inject(AuthService);
  private readonly settings = inject(UserSettingsStore);
  private readonly repository = inject(PlanningRepository);
  private readonly toast = inject(ToastService);

  readonly triage = signal<TriageMap>({});
  /** Palabras nuevas que ya empezaste hoy (cuentan para el límite diario). */
  readonly startedToday = signal(0);
  /** Cambia cada minuto para que el plan y el enfoque caduquen solos sin recargar. */
  private readonly clock = signal(Date.now());

  readonly today = computed(() => {
    this.clock();
    return toLocalDateKey(new Date());
  });
  readonly prefs = computed((): NewWordsPrefs => ({
    order: this.settings.settings().newWordsOrder,
    dailyNew: this.settings.settings().dailyNew,
  }));
  readonly plan = computed((): TodayPlan | null => {
    const { planDate, planItemIds, planLabel } = this.settings.settings();
    const plan = planDate ? { date: planDate, itemIds: planItemIds, label: planLabel ?? '' } : null;
    return isPlanActive(plan, this.today()) ? plan : null;
  });
  readonly planIds = computed(() => this.plan()?.itemIds ?? []);
  readonly focus = computed((): FocusSet | null => {
    const { focusSetId, focusUntil } = this.settings.settings();
    const focus = focusSetId && focusUntil ? { setId: focusSetId, until: focusUntil } : null;
    return isFocusActive(focus, new Date(this.clock())) ? focus : null;
  });
  /** Nuevas que todavía pueden entrar hoy en el repaso inteligente. */
  readonly allowance = computed(() => Math.max(0, this.prefs().dailyNew - this.startedToday()));

  constructor() {
    effect(() => {
      this.auth.userId();
      untracked(() => {
        this.triage.set({});
        this.startedToday.set(0);
      });
    });
    // Servicio raíz: vive lo mismo que la app, así que el intervalo no necesita limpiarse.
    setInterval(() => this.clock.set(Date.now()), 60_000);
  }

  /** Relee de la base de datos la Bandeja y las nuevas empezadas hoy. */
  async refresh(): Promise<void> {
    const [triage, started] = await Promise.all([
      this.repository.triage(),
      this.repository.startedSince(startOfLocalDay(new Date())),
    ]);
    this.triage.set(triage);
    this.startedToday.set(started);
  }

  setPrefs(prefs: NewWordsPrefs): void {
    void this.settings.update({ newWordsOrder: prefs.order, dailyNew: prefs.dailyNew });
  }

  setPlan(itemIds: readonly string[], label: string): void {
    const ids = [...new Set(itemIds)].slice(0, PLAN_MAX_WORDS);
    void this.settings.update(
      ids.length
        ? { planDate: this.today(), planItemIds: ids, planLabel: label }
        : { planDate: null, planItemIds: [], planLabel: null },
    );
  }

  clearPlan(): void {
    this.setPlan([], '');
  }

  setFocus(setId: string): void {
    void this.settings.update({
      focusSetId: setId,
      focusUntil: addDays(new Date(), FOCUS_DAYS).toISOString(),
    });
  }

  clearFocus(): void {
    void this.settings.update({ focusSetId: null, focusUntil: null });
  }

  /** Decisión de la Bandeja: se ve al momento y se guarda en la palabra. */
  decide(itemId: string, decision: TriageDecision | null): void {
    const next = { ...this.triage() };
    if (decision) next[itemId] = decision;
    else delete next[itemId];
    this.triage.set(next);
    this.repository.decide(itemId, decision).catch((error: unknown) => {
      this.toast.error(`No se pudo guardar tu decisión. ${toAppError(error).message}`);
    });
  }
}
