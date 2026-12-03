import { StudyDirection } from '../../../core/models/study-direction';

/**
 * Pistas antes de rendirse: en vez de pasar directo a «No la sabía», el estudiante puede pedir
 * ayuda progresiva. Usar una pista convierte «La sabía» en «Me costó» (sí la recordó, pero con
 * ayuda), así el aprendizaje sigue siendo honesto.
 */
export interface Hint {
  readonly kind: 'letters' | 'example' | 'more-letters';
  readonly label: string;
  readonly text: string;
}

/** Primera alternativa de una respuesta: «equipaje / maleta» → «equipaje». */
export function mainAnswer(answer: string): string {
  return answer.split(/[/;]/)[0].trim();
}

/**
 * Muestra las primeras `count` letras de cada palabra y oculta el resto con «_».
 * Espacios, guiones y apóstrofos se mantienen: «pase de abordar» (1) → «p___ d_ a______».
 */
export function letterHint(answer: string, count: number): string {
  return mainAnswer(answer)
    .split(/(\s+|-|')/)
    .map((part) => {
      if (!/\p{L}/u.test(part)) return part;
      const letters = [...part];
      return letters
        .map((char, index) => (index < count || !/\p{L}/u.test(char) ? char : '_'))
        .join('');
    })
    .join('');
}

/** Oculta el término (y formas simples: -s, -es, -ed, -ing) dentro de la frase de ejemplo. */
export function maskTerm(example: string, term: string): string {
  const escaped = term
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+');
  if (!escaped) return example;
  const pattern = new RegExp(`\\b${escaped}(?:s|es|ed|d|ing)?\\b`, 'gi');
  return example.replace(pattern, '____');
}

/** Pistas disponibles para una tarjeta, de menos a más ayuda. */
export function hintsFor(
  card: { readonly term: string; readonly translation: string; readonly example: string | null },
  direction: StudyDirection,
): Hint[] {
  const answer = direction === 'en_es' ? card.translation : card.term;
  const hints: Hint[] = [{ kind: 'letters', label: 'Primera letra', text: letterHint(answer, 1) }];

  if (card.example) {
    // EN→ES: la frase muestra cómo se usa la palabra. ES→EN: la frase con la palabra oculta.
    const text = direction === 'en_es' ? card.example : maskTerm(card.example, card.term);
    if (text !== card.example || direction === 'en_es') {
      hints.push({ kind: 'example', label: 'En una frase', text });
    }
  }

  const longest = Math.max(
    ...mainAnswer(answer)
      .split(/\s+/)
      .map((word) => word.length),
  );
  if (longest > 3) {
    const more = letterHint(answer, Math.ceil(longest / 2));
    if (more !== hints[0].text)
      hints.push({ kind: 'more-letters', label: 'Más letras', text: more });
  }
  return hints;
}
