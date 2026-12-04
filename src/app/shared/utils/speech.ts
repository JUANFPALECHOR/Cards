/**
 * Lectura en voz alta con la voz del navegador (Web Speech API). Es gratis y no gasta créditos
 * de ElevenLabs; si el navegador no la soporta, simplemente no suena.
 */
export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speak(text: string, options: { lang?: string; rate?: number } = {}): void {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = options.lang ?? 'en-US';
  utterance.rate = options.rate ?? 0.95;
  const voice = synth.getVoices().find((item) => item.lang.startsWith(utterance.lang.slice(0, 2)));
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
