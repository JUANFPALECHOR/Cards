import { levelAt, voiceEnvelope } from './voice-envelope';

const RATE = 6000;

/** 0,5 s de silencio, 0,5 s de voz y 0,5 s de silencio. */
function recording(volume: number): Float32Array {
  return Float32Array.from({ length: RATE * 1.5 }, (_, i) =>
    i >= RATE / 2 && i < RATE ? Math.sin(i) * volume : 0,
  );
}

describe('voiceEnvelope', () => {
  it('abre la boca donde hay voz y la cierra en los silencios', () => {
    const envelope = voiceEnvelope(recording(0.8), RATE);
    expect(levelAt(envelope, 0.25)).toBe(0);
    expect(levelAt(envelope, 0.75)).toBeGreaterThan(80);
    expect(levelAt(envelope, 1.4)).toBe(0);
  });

  it('no depende de si la grabación es alta o baja', () => {
    const loud = voiceEnvelope(recording(0.9), RATE);
    const quiet = voiceEnvelope(recording(0.05), RATE);
    expect(Math.abs(levelAt(loud, 0.75) - levelAt(quiet, 0.75))).toBeLessThanOrEqual(1);
  });

  it('un audio en silencio, vacío o ya terminado deja la boca cerrada', () => {
    expect([...voiceEnvelope(new Float32Array(300), RATE)].every((level) => level === 0)).toBe(
      true,
    );
    expect(levelAt(voiceEnvelope(new Float32Array(0), RATE), 0)).toBe(0);
    expect(levelAt(voiceEnvelope(recording(0.8), RATE), 99)).toBe(0);
  });
});
