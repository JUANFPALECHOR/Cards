import {
  DEFAULT_NEW_WORDS_PREFS,
  OrderContext,
  forecastDays,
  inboxOf,
  isFocusActive,
  isPlanActive,
  newAllowance,
  orderNewWords,
  planFromSet,
  pruneTriage,
  roundRobin,
  seededShuffle,
  surprisePick,
} from './planning';

const word = (itemId: string, setId: string) => ({ itemId, setId });
// Orden de creación: el conjunto «a» es viejo y tiene muchas; «b» es nuevo.
const WORDS = [
  word('a1', 'a'),
  word('a2', 'a'),
  word('a3', 'a'),
  word('a4', 'a'),
  word('b1', 'b'),
  word('b2', 'b'),
];
const context = (overrides: Partial<OrderContext> = {}): OrderContext => ({
  prefs: DEFAULT_NEW_WORDS_PREFS,
  triage: {},
  focusSetId: null,
  planIds: [],
  seed: '2026-12-04',
  ...overrides,
});
const ids = (list: readonly { itemId: string }[]) => list.map((item) => item.itemId);

describe('orden de las palabras nuevas', () => {
  it('por defecto mezcla conjuntos: uno nuevo no queda detrás de todos los viejos', () => {
    expect(ids(orderNewWords(WORDS, context()))).toEqual(['a1', 'b1', 'a2', 'b2', 'a3', 'a4']);
  });

  it('respeta las preferencias de más antiguas y más recientes', () => {
    const oldest = context({ prefs: { ...DEFAULT_NEW_WORDS_PREFS, order: 'oldest' } });
    const newest = context({ prefs: { ...DEFAULT_NEW_WORDS_PREFS, order: 'newest' } });
    expect(ids(orderNewWords(WORDS, oldest))).toEqual(['a1', 'a2', 'a3', 'a4', 'b1', 'b2']);
    expect(ids(orderNewWords(WORDS, newest))).toEqual(['b2', 'b1', 'a4', 'a3', 'a2', 'a1']);
  });

  it('al azar es estable durante el día (misma semilla)', () => {
    const random = context({ prefs: { ...DEFAULT_NEW_WORDS_PREFS, order: 'random' } });
    expect(orderNewWords(WORDS, random)).toEqual(orderNewWords(WORDS, random));
    expect([...ids(orderNewWords(WORDS, random))].sort()).toEqual(ids(WORDS).sort());
  });

  it('prioridad: plan, «Aprender ya», enfoque y el resto; «Más tarde» queda fuera', () => {
    const result = orderNewWords(
      WORDS,
      context({
        planIds: ['a4', 'b2'],
        triage: { a3: 'now', a1: 'later', b2: 'later' },
        focusSetId: 'b',
      }),
    );
    // b2 está en el plan: entra aunque estuviera para más tarde.
    expect(ids(result)).toEqual(['a4', 'b2', 'a3', 'b1', 'a2']);
  });

  it('roundRobin reparte por turnos', () => {
    expect(ids(roundRobin([word('x1', 'x'), word('x2', 'x'), word('y1', 'y')]))).toEqual([
      'x1',
      'y1',
      'x2',
    ]);
  });

  it('seededShuffle no pierde elementos', () => {
    expect(seededShuffle([1, 2, 3, 4, 5], 'abc').sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('límites, plan y enfoque', () => {
  it('cuenta las nuevas que ya entraron hoy', () => {
    const prefs = { ...DEFAULT_NEW_WORDS_PREFS, dailyNew: 10 };
    expect(
      newAllowance(prefs, { date: '2026-12-04', itemIds: ['a', 'b', 'c'] }, '2026-12-04'),
    ).toBe(7);
    // Lo de ayer no cuenta.
    expect(newAllowance(prefs, { date: '2026-12-03', itemIds: ['a'] }, '2026-12-04')).toBe(10);
    expect(
      newAllowance(prefs, { date: '2026-12-04', itemIds: Array(12).fill('x') }, '2026-12-04'),
    ).toBe(0);
  });

  it('pronostica cuántos días tardan en llegar las que esperan', () => {
    expect(forecastDays(0, 10)).toBe(0);
    expect(forecastDays(47, 15)).toBe(4);
    expect(forecastDays(5, 0)).toBe(5);
  });

  it('el plan caduca al cambiar de día y el enfoque al vencer', () => {
    expect(isPlanActive({ date: '2026-12-04', itemIds: ['a'], label: 'x' }, '2026-12-04')).toBe(
      true,
    );
    expect(isPlanActive({ date: '2026-12-03', itemIds: ['a'], label: 'x' }, '2026-12-04')).toBe(
      false,
    );
    expect(isPlanActive({ date: '2026-12-04', itemIds: [], label: 'x' }, '2026-12-04')).toBe(false);
    const focus = { setId: 's', setName: 'S', until: '2026-12-10T00:00:00Z' };
    expect(isFocusActive(focus, new Date('2026-12-09T00:00:00Z'))).toBe(true);
    expect(isFocusActive(focus, new Date('2026-12-11T00:00:00Z'))).toBe(false);
  });

  it('plan de un conjunto: lo que más falta primero y sin las aprendidas', () => {
    const words = [
      { ...word('n', 's'), status: 'new' as const },
      { ...word('l', 's'), status: 'learned' as const },
      { ...word('d', 's'), status: 'difficult' as const },
      { ...word('g', 's'), status: 'learning' as const },
      { ...word('o', 'other'), status: 'new' as const },
    ];
    expect(ids(planFromSet(words, 's', 10))).toEqual(['d', 'g', 'n']);
    expect(ids(planFromSet(words, 's', 2))).toEqual(['d', 'g']);
  });

  it('sorpresa: mitad nuevas y mitad en marcha, completando si falta de un tipo', () => {
    const pool = [
      ...['n1', 'n2', 'n3', 'n4'].map((id) => ({ ...word(id, 'a'), isNew: true })),
      { ...word('s1', 'b'), isNew: false },
    ];
    const picked = surprisePick(pool, 4, 'seed');
    expect(picked).toHaveLength(4);
    expect(picked.filter((item) => !item.isNew)).toHaveLength(1);
    expect(new Set(ids(picked)).size).toBe(4);
  });
});

describe('bandeja', () => {
  it('muestra las nuevas sin decisión y limpia decisiones viejas', () => {
    expect(ids(inboxOf(WORDS, { a1: 'now', b1: 'later' }))).toEqual(['a2', 'a3', 'a4', 'b2']);
    const triage = { a1: 'now' as const, gone: 'later' as const };
    expect(pruneTriage(triage, new Set(['a1']))).toEqual({ a1: 'now' });
    // Sin cambios devuelve el mismo objeto (evita escrituras inútiles).
    expect(pruneTriage(triage, new Set(['a1', 'gone']))).toBe(triage);
  });
});
