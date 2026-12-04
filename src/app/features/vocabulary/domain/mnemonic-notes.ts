import { NOTES_MAX } from '../models/vocabulary-item';

/** Prefijo con el que se guarda el truco dentro de las notas de la palabra. */
export const MNEMONIC_PREFIX = 'Truco:';
/** Prefijo de versiones anteriores (con un emoji delante): se sigue reconociendo. */
const LEGACY_PREFIX = String.fromCodePoint(0x1f4a1) + ' Truco:';

function prefixOf(line: string): string | null {
  if (line.startsWith(MNEMONIC_PREFIX)) return MNEMONIC_PREFIX;
  if (line.startsWith(LEGACY_PREFIX)) return LEGACY_PREFIX;
  return null;
}

/** Truco ya guardado en las notas (el último), o null. */
export function mnemonicFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const last = notes
    .split('\n')
    .map((line) => {
      const prefix = prefixOf(line);
      return prefix ? line.slice(prefix.length).trim() : null;
    })
    .filter((value): value is string => value !== null)
    .at(-1);
  return last || null;
}

/**
 * Notas con el truco añadido al final (o reemplazando el anterior, también el de formato antiguo).
 * null si no cabe en el límite de las notas.
 */
export function notesWithMnemonic(
  notes: string | null | undefined,
  mnemonic: string,
): string | null {
  const kept = (notes ?? '')
    .split('\n')
    .filter((line) => prefixOf(line) === null)
    .join('\n')
    .trim();
  const line = `${MNEMONIC_PREFIX} ${mnemonic.trim()}`;
  const result = kept ? `${kept}\n\n${line}` : line;
  return result.length <= NOTES_MAX ? result : null;
}
