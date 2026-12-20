import { TimedLine } from './timeline';

/**
 * «Completa la letra»: mientras suena la canción, algunas palabras se ocultan y hay que escribirlas.
 * Si una línea termina sin completar sus huecos, la canción espera. Cuatro niveles: cuantas más
 * palabras ocultas, más difícil. Las palabras que el usuario ya guardó se ocultan primero.
 */

export type ClozeLevel = 1 | 2 | 3 | 4;

export interface ClozeLevelInfo {
  readonly level: ClozeLevel;
  readonly name: string;
  readonly description: string;
  /** Parte de las palabras que se ocultan. */
  readonly ratio: number;
  /** Se muestra la primera letra de cada hueco. */
  readonly firstLetter: boolean;
  /** Palabras más cortas que esto no se ocultan (salvo en Experto). */
  readonly minLength: number;
  /** Evita ocultar palabras muy comunes («the», «and»…). */
  readonly skipCommon: boolean;
}

export const CLOZE_LEVELS: readonly ClozeLevelInfo[] = [
  {
    level: 1,
    name: 'Principiante',
    description: '1 de cada 10 palabras, con la primera letra de ayuda.',
    ratio: 0.1,
    firstLetter: true,
    minLength: 3,
    skipCommon: true,
  },
  {
    level: 2,
    name: 'Intermedio',
    description: '1 de cada 4 palabras.',
    ratio: 0.25,
    firstLetter: false,
    minLength: 3,
    skipCommon: true,
  },
  {
    level: 3,
    name: 'Avanzado',
    description: 'La mitad de las palabras.',
    ratio: 0.5,
    firstLetter: false,
    minLength: 2,
    skipCommon: false,
  },
  {
    level: 4,
    name: 'Experto',
    description: 'Toda la letra: escribe cada palabra.',
    ratio: 1,
    firstLetter: false,
    minLength: 1,
    skipCommon: false,
  },
];

export function levelInfo(level: ClozeLevel): ClozeLevelInfo {
  return CLOZE_LEVELS[level - 1];
}

/** Para pasar al siguiente nivel hace falta al menos una estrella. */
export const UNLOCK_STARS = 1;

const COMMON = new Set(
  (
    'a an the and or but so to of in on at by for from with as is am are was were be been ' +
    'it its i me my you your he him his she her we us our they them their this that oh ' +
    'yeah ooh ah na la uh hey do does did not no if up'
  ).split(' '),
);

export interface Blank {
  /** `${línea}:${palabra}` */
  readonly key: string;
  readonly line: number;
  readonly word: number;
  /** La palabra tal como se ve, sin signos alrededor («don't», «Hello»). */
  readonly answer: string;
  /** Lo que hay que escribir, normalizado (sin acentos, apóstrofos ni mayúsculas). */
  readonly expected: string;
}

export type BlankStatus = 'pending' | 'correct' | 'hinted' | 'missed';

export interface BlankState {
  readonly status: BlankStatus;
  /** Lo que lleva escrito (solo mientras está pendiente). */
  readonly typed: string;
  /** Letras reveladas con «Pista». */
  readonly hints: number;
}

/** Lo que la letra necesita para dibujar un hueco. */
export interface BlankView {
  readonly blank: Blank;
  readonly state: BlankState;
  readonly firstLetter: boolean;
}

export function wordKey(line: number, word: number): string {
  return `${line}:${word}`;
}

/** Separa los signos de alrededor: «"Hello, » → { lead: '"', core: 'Hello', trail: ', ' }. */
export function splitToken(text: string): { lead: string; core: string; trail: string } {
  const match = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su.exec(text);
  if (!match || !match[2]) return { lead: text, core: '', trail: '' };
  return { lead: match[1], core: match[2], trail: match[3] };
}

/** Minúsculas, sin acentos y sin nada que no sea letra o número. «Don’t» → «dont». */
export function normalizeWord(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Generador pseudoaleatorio con semilla (el mismo nivel elige los mismos huecos cada vez). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashText(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface PlanOptions {
  /** Palabras del vocabulario del usuario, normalizadas: se ocultan primero. */
  readonly known?: ReadonlySet<string>;
  readonly seed?: number;
}

/**
 * Elige qué palabras ocultar, repartidas por toda la canción: cada línea aporta su parte
 * (arrastrando decimales para que el total cuadre) y dentro de la línea se prefieren las palabras
 * que el usuario ya guardó y las más largas.
 */
export function planBlanks(
  timeline: readonly TimedLine[],
  level: ClozeLevel,
  options: PlanOptions = {},
): Blank[] {
  const info = levelInfo(level);
  const random = seededRandom((options.seed ?? 1) * 31 + level);
  const known = options.known ?? new Set<string>();
  const blanks: Blank[] = [];
  let carry = 0;

  for (const line of timeline) {
    if (line.gap) continue;
    const candidates = line.words
      .map((word, index) => {
        const core = splitToken(word.text).core;
        const expected = normalizeWord(core);
        return { index, core, expected };
      })
      .filter((word) => word.expected.length > 0);
    if (!candidates.length) continue;

    const eligible = candidates.filter(
      (word) =>
        word.expected.length >= info.minLength &&
        !(info.skipCommon && COMMON.has(word.expected)) &&
        !/^\d+$/.test(word.expected),
    );
    carry += candidates.length * info.ratio;
    const take = Math.min(eligible.length, Math.floor(carry + 1e-9));
    if (take <= 0) continue;
    carry -= take;

    const ranked = eligible
      .map((word) => ({
        ...word,
        score:
          (known.has(word.expected) ? 100 : 0) + Math.min(word.expected.length, 9) + random() * 4,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, take)
      .sort((a, b) => a.index - b.index);

    for (const word of ranked) {
      blanks.push({
        key: wordKey(line.index, word.index),
        line: line.index,
        word: word.index,
        answer: word.core,
        expected: word.expected,
      });
    }
  }
  return blanks;
}

export type TypedCheck = 'correct' | 'partial' | 'wrong' | 'empty';

/** «correct» si ya está completa, «partial» si va bien encaminada, «wrong» si no. */
export function checkTyped(typed: string, blank: Blank): TypedCheck {
  const value = normalizeWord(typed);
  if (!value) return 'empty';
  if (value === blank.expected) return 'correct';
  return blank.expected.startsWith(value) ? 'partial' : 'wrong';
}

/**
 * Pista: la parte correcta de lo escrito más la siguiente letra de la respuesta (respetando
 * apóstrofos y mayúsculas de la palabra original).
 */
export function revealPrefix(blank: Blank, letters: number): string {
  let count = 0;
  let result = '';
  for (const char of blank.answer) {
    if (count >= letters) break;
    result += char;
    if (normalizeWord(char)) count++;
  }
  return result;
}

/** Cuántas letras normalizadas del inicio están bien escritas. */
export function correctLetters(typed: string, blank: Blank): number {
  const value = normalizeWord(typed);
  let count = 0;
  while (count < value.length && value[count] === blank.expected[count]) count++;
  return count;
}

export const POINTS_PER_BLANK = 10;
const POINTS_PER_HINT = 3;
const MIN_HINTED_POINTS = 2;

export function pointsFor(state: BlankState): number {
  if (state.status === 'correct') return POINTS_PER_BLANK;
  if (state.status === 'hinted') {
    return Math.max(MIN_HINTED_POINTS, POINTS_PER_BLANK - POINTS_PER_HINT * state.hints);
  }
  return 0;
}

export interface ClozeSummary {
  readonly total: number;
  readonly correct: number;
  readonly hinted: number;
  readonly missed: number;
  readonly points: number;
  readonly maxPoints: number;
  readonly stars: 0 | 1 | 2 | 3;
}

export function starsFor(points: number, maxPoints: number): 0 | 1 | 2 | 3 {
  if (maxPoints <= 0) return 0;
  const share = points / maxPoints;
  if (share >= 0.9) return 3;
  if (share >= 0.7) return 2;
  if (share >= 0.5) return 1;
  return 0;
}

export function summarize(
  blanks: readonly Blank[],
  states: ReadonlyMap<string, BlankState>,
): ClozeSummary {
  let correct = 0;
  let hinted = 0;
  let missed = 0;
  let points = 0;
  for (const blank of blanks) {
    const state = states.get(blank.key);
    if (!state) continue;
    if (state.status === 'correct') correct++;
    else if (state.status === 'hinted') hinted++;
    else if (state.status === 'missed') missed++;
    points += pointsFor(state);
  }
  const maxPoints = blanks.length * POINTS_PER_BLANK;
  return {
    total: blanks.length,
    correct,
    hinted,
    missed,
    points,
    maxPoints,
    stars: starsFor(points, maxPoints),
  };
}

/** Para guardar una palabra de la letra: sin signos y en minúscula (salvo «I», «I'm»…). */
export function cleanTerm(pieces: readonly string[]): string {
  return pieces
    .map((piece) => splitToken(piece).core)
    .filter(Boolean)
    .map((core) => (/^I(['’]|$)/.test(core) ? core : core.toLowerCase()))
    .join(' ')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
