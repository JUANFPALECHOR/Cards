import { LyricLine, SyncLevel } from './song';

/**
 * Línea de tiempo de la letra: cada línea con sus palabras y el tiempo de cada una.
 * Si la fuente solo da el inicio de cada línea, las palabras se estiman repartiendo la línea
 * según las sílabas de cada palabra (las palabras largas duran más).
 */

export interface TimedWord {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface TimedLine {
  readonly index: number;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly words: readonly TimedWord[];
  /** Pausa instrumental (línea sin texto). */
  readonly gap: boolean;
  /** Las palabras se estimaron (la fuente solo daba el tiempo de la línea). */
  readonly estimated: boolean;
}

/** Duración aproximada de una sílaba cantada; sirve para no estirar una línea durante un solo. */
const SYLLABLE_MS = 330;
const MIN_LINE_MS = 700;
/** Si no se conoce el final de la última línea. */
const LAST_LINE_MS = 4000;

/** Sílabas aproximadas (grupos de vocales); suficiente para repartir el tiempo de una línea. */
export function syllables(word: string): number {
  const letters = word.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
  if (!letters) return 0;
  if (/^\d+$/.test(letters)) return Math.max(1, letters.length);
  const groups = letters.match(/[aeiouyáéíóúàèìòùâêîôûäëïöüæœ]+/g)?.length ?? 0;
  // «make», «time»: la e final suele ser muda en inglés.
  const silentE = groups > 1 && /[^aeiouy]e$/.test(letters) && !/le$/.test(letters) ? 1 : 0;
  return Math.max(1, groups - silentE);
}

/** Divide una línea en palabras conservando el espacio que sigue a cada una. */
export function splitWords(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}

/** Reparte el tiempo de una línea entre sus palabras según sus sílabas. */
export function estimateWords(text: string, start: number, end: number): TimedWord[] {
  const pieces = splitWords(text);
  if (!pieces.length) return [];
  // Cada palabra pesa sus sílabas más un poco por las consonantes y la pausa entre palabras.
  const weights = pieces.map((piece) => syllables(piece) + 0.4);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const available = Math.max(MIN_LINE_MS, end - start);
  // Una línea cantada rara vez dura más que sus sílabas: el resto es silencio o instrumento.
  const singing = Math.min(available, Math.max(MIN_LINE_MS, total * SYLLABLE_MS));
  let cursor = start;
  return pieces.map((piece, index) => {
    const duration = (weights[index] / total) * singing;
    const word = { start: Math.round(cursor), end: Math.round(cursor + duration), text: piece };
    cursor += duration;
    return word;
  });
}

export function buildTimeline(lines: readonly LyricLine[], level: SyncLevel): TimedLine[] {
  if (level === 'none') return [];
  const timed = lines.filter(
    (line): line is LyricLine & { start: number } => typeof line.start === 'number',
  );
  return timed.map((line, index) => {
    const next = timed[index + 1]?.start ?? null;
    const end = Math.max(
      line.start + 1,
      line.end ?? line.words?.at(-1)?.end ?? next ?? line.start + LAST_LINE_MS,
    );
    const text = line.text.trim();
    const real = line.words?.length
      ? line.words.map((word) => ({ start: word.start, end: word.end, text: word.text }))
      : null;
    // Las palabras reales se cantan hasta la siguiente línea como mucho.
    const words =
      real ?? estimateWords(text, line.start, next !== null ? Math.min(end, next) : end);
    return {
      index,
      start: line.start,
      end,
      text,
      words,
      gap: !text,
      estimated: !real && !!text,
    };
  });
}

/**
 * Línea actual: la última que ya empezó. Durante el silencio entre dos líneas se mantiene la
 * anterior (es lo que el usuario acaba de oír). Antes de la primera: -1.
 */
export function currentLineIndex(timeline: readonly TimedLine[], ms: number): number {
  let low = 0;
  let high = timeline.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (timeline[mid].start <= ms) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

/** 0 = aún no empieza, 1 = ya terminó; entre medias, cuánto se ha cantado de la palabra. */
export function wordProgress(word: TimedWord, ms: number): number {
  if (ms <= word.start) return 0;
  if (ms >= word.end) return 1;
  return (ms - word.start) / (word.end - word.start);
}

/** Primera línea con letra que empieza después de `ms` (para calibrar el desfase). */
export function nextSungLine(timeline: readonly TimedLine[], ms: number): TimedLine | null {
  return timeline.find((line) => !line.gap && line.start > ms) ?? null;
}
