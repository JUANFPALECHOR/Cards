import { IconName } from '../../../shared/ui/atoms/icon/icon';

/**
 * «Historia con tus palabras»: tipos, géneros y la lógica pura del reto (huecos y puntuación).
 * La historia la escribe la IA (Edge Function `complete-vocabulary`, kind = "story").
 */

export type StoryGenre =
  'mystery' | 'scifi' | 'comedy' | 'romance' | 'horror' | 'adventure' | 'fantasy' | 'telenovela';
export type StoryLevel = 'easy' | 'medium' | 'hard';

export interface GenreInfo {
  readonly id: StoryGenre;
  readonly label: string;
  readonly icon: IconName;
  readonly tagline: string;
  /** Degradado de la portada. */
  readonly colors: readonly [string, string];
}

export const GENRES: readonly GenreInfo[] = [
  {
    id: 'mystery',
    label: 'Misterio',
    icon: 'search',
    tagline: 'Pistas, sospechosos y un giro',
    colors: ['#1e3a8a', '#7c3aed'],
  },
  {
    id: 'scifi',
    label: 'Ciencia ficción',
    icon: 'rocket',
    tagline: 'Robots, naves y viajes en el tiempo',
    colors: ['#0f766e', '#2563eb'],
  },
  {
    id: 'comedy',
    label: 'Comedia',
    icon: 'smile',
    tagline: 'Enredos absurdos',
    colors: ['#f59e0b', '#ef4444'],
  },
  {
    id: 'horror',
    label: 'Terror',
    icon: 'ghost',
    tagline: 'Miedo de fogata, sin sangre',
    colors: ['#111827', '#7f1d1d'],
  },
  {
    id: 'adventure',
    label: 'Aventura',
    icon: 'compass',
    tagline: 'Mapas, peligro y tesoros',
    colors: ['#166534', '#ca8a04'],
  },
  {
    id: 'fantasy',
    label: 'Fantasía',
    icon: 'wand',
    tagline: 'Magia y animales que hablan',
    colors: ['#6d28d9', '#db2777'],
  },
  {
    id: 'romance',
    label: 'Romance',
    icon: 'heart',
    tagline: 'Comedia romántica',
    colors: ['#be185d', '#f97316'],
  },
  {
    id: 'telenovela',
    label: 'Telenovela',
    icon: 'mask',
    tagline: 'Gemelos, secretos y traiciones',
    colors: ['#9f1239', '#7e22ce'],
  },
];

export const LEVELS: readonly { id: StoryLevel; label: string; hint: string }[] = [
  { id: 'easy', label: 'Fácil', hint: 'A2 · frases cortas' },
  { id: 'medium', label: 'Media', hint: 'B1 · más variedad' },
  { id: 'hard', label: 'Reto', hint: 'B2 · expresiones' },
];

export const STORY_MIN_WORDS = 3;
export const STORY_MAX_WORDS = 10;

export interface StoryWord {
  readonly itemId: string;
  readonly term: string;
  readonly translation: string;
}

export interface StoryQuestion {
  readonly question: string;
  readonly options: readonly string[];
  readonly answer: number;
}

export interface Story {
  readonly title: string;
  readonly titleEs: string;
  readonly paragraphs: readonly { readonly en: string; readonly es: string }[];
  readonly questions: readonly StoryQuestion[];
}

export interface StoryParams {
  readonly words: readonly StoryWord[];
  readonly genre: StoryGenre;
  readonly level: StoryLevel;
  readonly hero: string | null;
  readonly twist: boolean;
}

/** Historia guardada en este navegador: releerla no gasta IA. */
export interface SavedStory {
  readonly id: string;
  readonly createdAt: string;
  readonly params: StoryParams;
  readonly story: Story;
}

export type Segment =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'word'; readonly text: string; readonly word: StoryWord };

/**
 * Párrafo → trozos de texto y palabras objetivo. La IA marca cada uso como {{texto|palabra}}
 * (el texto puede estar conjugado: «delayed» para «delay»); {{texto}} solo vale si es exacto.
 */
export function segmentsOf(paragraph: string, words: readonly StoryWord[]): Segment[] {
  const byTerm = new Map(words.map((word) => [word.term.toLocaleLowerCase('en'), word]));
  return paragraph
    .split(/(\{\{[^{}]+\}\})/)
    .filter((part) => part.length > 0)
    .map((part): Segment => {
      const inner = /^\{\{([^{}]+)\}\}$/.exec(part)?.[1];
      if (!inner) return { kind: 'text', text: part };
      const [shown, term] = inner.split('|');
      const word = byTerm.get((term ?? shown).trim().toLocaleLowerCase('en'));
      return word ? { kind: 'word', text: shown.trim(), word } : { kind: 'text', text: shown };
    });
}

/** Un hueco del reto: una aparición de una palabra objetivo. */
export interface Blank {
  readonly id: number;
  readonly paragraph: number;
  /** Posición del trozo dentro del párrafo (segmentsOf). */
  readonly segment: number;
  readonly word: StoryWord;
  /** Forma exacta en la historia (mayúscula inicial, por ejemplo). */
  readonly text: string;
}

/** Huecos del reto: como máximo uno por palabra (su primera aparición) para no repetir. */
export function blanksOf(story: Story, words: readonly StoryWord[]): Blank[] {
  const seen = new Set<string>();
  const blanks: Blank[] = [];
  story.paragraphs.forEach((paragraph, index) => {
    segmentsOf(paragraph.en, words).forEach((segment, position) => {
      if (segment.kind !== 'word' || seen.has(segment.word.itemId)) return;
      seen.add(segment.word.itemId);
      blanks.push({
        id: blanks.length,
        paragraph: index,
        segment: position,
        word: segment.word,
        text: segment.text,
      });
    });
  });
  return blanks;
}

/** Palabras que aparecen en la historia. */
export function usedWords(story: Story, words: readonly StoryWord[]): StoryWord[] {
  return blanksOf(story, words).map((blank) => blank.word);
}

/** 1–3 estrellas según los aciertos a la primera del reto y de las preguntas. */
export function starsFor(
  firstTry: number,
  blanks: number,
  quizRight: number,
  quizTotal: number,
): number {
  const total = blanks + quizTotal;
  if (total === 0) return 3;
  const ratio = (firstTry + quizRight) / total;
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.6) return 2;
  return 1;
}

/** Puntos: 100 por hueco a la primera, 40 si costó, 150 por pregunta y bonus por la mejor racha. */
export function storyPoints(
  firstTry: number,
  blanks: number,
  quizRight: number,
  bestCombo: number,
): number {
  return (
    firstTry * 100 + (blanks - firstTry) * 40 + quizRight * 150 + Math.max(0, bestCombo - 1) * 25
  );
}

/** Traducción principal de una palabra («banco / orilla» → «banco»). */
export function mainTranslation(word: StoryWord): string {
  return word.translation.split(/[/;]/)[0].trim() || word.translation;
}

const INFLECTED = '(?:s|es|d|ed|ing)?';
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Traducción al español lista para mostrar: cada palabra objetivo aparece en español y resaltada.
 * Si la IA dejó la palabra en inglés (marcada o no), se muestra tu traducción en su lugar.
 */
export function spanishSegments(es: string, words: readonly StoryWord[]): Segment[] {
  const result: Segment[] = [];
  for (const segment of segmentsOf(es, words)) {
    if (segment.kind === 'word') {
      const english = new RegExp(`^${escapeRegExp(segment.word.term)}${INFLECTED}$`, 'i');
      result.push(
        english.test(segment.text) ? { ...segment, text: mainTranslation(segment.word) } : segment,
      );
      continue;
    }
    result.push(...replaceEnglish(segment.text, words));
  }
  return result;
}

/** Palabras objetivo que quedaron en inglés dentro de un texto en español. */
function replaceEnglish(text: string, words: readonly StoryWord[]): Segment[] {
  if (words.length === 0) return [{ kind: 'text', text }];
  const byTerm = new Map(words.map((word) => [word.term.toLocaleLowerCase('en'), word]));
  const terms = [...words]
    .map((word) => word.term)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  const pattern = new RegExp(`\\b(${terms.join('|')})${INFLECTED}\\b`, 'gi');
  const segments: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const word = byTerm.get(match[1].toLocaleLowerCase('en'));
    if (!word || match.index === undefined) continue;
    if (match.index > last) segments.push({ kind: 'text', text: text.slice(last, match.index) });
    segments.push({ kind: 'word', text: mainTranslation(word), word });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ kind: 'text', text: text.slice(last) });
  return segments;
}
