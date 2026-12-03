import { mnemonicFromNotes, notesWithMnemonic } from './mnemonic-notes';

describe('mnemonic notes', () => {
  it('lee el truco guardado entre otras notas', () => {
    expect(mnemonicFromNotes(null)).toBeNull();
    expect(mnemonicFromNotes('Se usa en aeropuertos.')).toBeNull();
    expect(mnemonicFromNotes('Nota.\n\n💡 Truco: Tu EQUIPAJE pide LUGAR.')).toBe(
      'Tu EQUIPAJE pide LUGAR.',
    );
  });

  it('añade el truco al final y reemplaza el anterior', () => {
    expect(notesWithMnemonic(null, 'Uno.')).toBe('💡 Truco: Uno.');
    expect(notesWithMnemonic('Nota.', 'Uno.')).toBe('Nota.\n\n💡 Truco: Uno.');
    expect(notesWithMnemonic('Nota.\n\n💡 Truco: Viejo.', 'Nuevo.')).toBe(
      'Nota.\n\n💡 Truco: Nuevo.',
    );
  });

  it('devuelve null si no cabe en las notas', () => {
    expect(notesWithMnemonic('x'.repeat(990), 'Un truco largo.')).toBeNull();
  });
});
