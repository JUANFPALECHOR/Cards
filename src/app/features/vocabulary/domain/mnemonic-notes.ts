import { NOTES_MAX } from '../models/vocabulary-item';

/** Prefijo con el que se guarda el truco dentro de las notas de la palabra. */
export const MNEMONIC_PREFIX = '💡 Truco:';

/** Truco ya guardado en las notas (el último), o null. */
export function mnemonicFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const lines = notes.split('\n').filter((line) => line.startsWith(MNEMONIC_PREFIX));
  const last = lines.at(-1)?.slice(MNEMONIC_PREFIX.length).trim();
  return last || null;
}

/**
 * Notas con el truco añadido al final (o reemplazando el anterior).
 * null si no cabe en el límite de las notas.
 */
export function notesWithMnemonic(
  notes: string | null | undefined,
  mnemonic: string,
): string | null {
  const kept = (notes ?? '')
    .split('\n')
    .filter((line) => !line.startsWith(MNEMONIC_PREFIX))
    .join('\n')
    .trim();
  const line = `${MNEMONIC_PREFIX} ${mnemonic.trim()}`;
  const result = kept ? `${kept}\n\n${line}` : line;
  return result.length <= NOTES_MAX ? result : null;
}
