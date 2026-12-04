import { mnemonicFromNotes, notesWithMnemonic } from './mnemonic-notes';

const LEGACY = String.fromCodePoint(0x1f4a1) + ' Truco:';

describe('mnemonic notes', () => {
  it('lee el truco guardado entre otras notas (también el de formato antiguo)', () => {
    expect(mnemonicFromNotes(null)).toBeNull();
    expect(mnemonicFromNotes('Se usa en aeropuertos.')).toBeNull();
    expect(mnemonicFromNotes('Nota.\n\nTruco: Tu EQUIPAJE pide LUGAR.')).toBe(
      'Tu EQUIPAJE pide LUGAR.',
    );
    expect(mnemonicFromNotes(`Nota.\n\n${LEGACY} Viejo.`)).toBe('Viejo.');
  });

  it('añade el truco al final y reemplaza el anterior', () => {
    expect(notesWithMnemonic(null, 'Uno.')).toBe('Truco: Uno.');
    expect(notesWithMnemonic('Nota.', 'Uno.')).toBe('Nota.\n\nTruco: Uno.');
    expect(notesWithMnemonic('Nota.\n\nTruco: Viejo.', 'Nuevo.')).toBe('Nota.\n\nTruco: Nuevo.');
    expect(notesWithMnemonic(`Nota.\n\n${LEGACY} Viejo.`, 'Nuevo.')).toBe('Nota.\n\nTruco: Nuevo.');
  });

  it('devuelve null si no cabe en las notas', () => {
    expect(notesWithMnemonic('x'.repeat(990), 'Un truco largo.')).toBeNull();
  });
});
