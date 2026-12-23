/** Muestras de volumen por segundo de audio. */
export const ENVELOPE_RATE = 60;

/**
 * Volumen de un audio a lo largo del tiempo, de 0 a 100, para mover una boca con él.
 * Se mide la energía de cada tramo y se compara con lo más fuerte del propio audio, así que una
 * grabación baja abre la boca tanto como una alta. Lo que suena casi a silencio queda en 0.
 */
export function voiceEnvelope(samples: Float32Array, sampleRate: number): Uint8Array {
  const size = Math.max(1, Math.round(sampleRate / ENVELOPE_RATE));
  const energy = new Float32Array(Math.ceil(samples.length / size));
  for (let i = 0; i < energy.length; i++) {
    const end = Math.min(samples.length, (i + 1) * size);
    let sum = 0;
    for (let j = i * size; j < end; j++) sum += samples[j] * samples[j];
    energy[i] = Math.sqrt(sum / (end - i * size));
  }

  const loudest = [...energy].sort((a, b) => a - b)[Math.floor(energy.length * 0.95)] ?? 0;
  const envelope = new Uint8Array(energy.length);
  if (loudest === 0) return envelope;

  let level = 0;
  for (let i = 0; i < energy.length; i++) {
    const relative = Math.min(1, energy[i] / loudest);
    const target = relative < 0.08 ? 0 : relative ** 0.7;
    // Abre rápido y cierra un poco más lento, como una boca de verdad.
    level += (target - level) * (target > level ? 0.6 : 0.35);
    envelope[i] = Math.round(level * 100);
  }
  return envelope;
}

/** Apertura en el segundo `time` del audio. */
export function levelAt(envelope: Uint8Array, time: number): number {
  return envelope[Math.floor(time * ENVELOPE_RATE)] ?? 0;
}
