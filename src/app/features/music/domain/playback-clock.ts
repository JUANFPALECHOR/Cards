/**
 * Reloj de reproducción suavizado.
 *
 * El reproductor de YouTube informa la posición del video a saltos (cada ~100–250 ms). Para que el
 * resaltado avance fluido en cada fotograma, entre dos informes se extrapola con el reloj del
 * navegador. Reglas:
 *   · Un salto grande (adelantar, retroceder, buscar) se aplica al instante.
 *   · Un informe un poco atrasado respecto a lo extrapolado no hace retroceder el resaltado
 *     (evita parpadeos); el reloj espera a que el video lo alcance.
 */
export class PlaybackClock {
  /** Posición del video en el último ancla (ms). */
  private anchorMedia = 0;
  /** Momento del navegador (performance.now) del último ancla. */
  private anchorAt = 0;
  private lastReported = Number.NaN;
  private playing = false;
  private rate = 1;

  /** Diferencia a partir de la cual se considera un salto (búsqueda) y no un desfase normal. */
  static readonly JUMP_MS = 800;
  /** Cuánto puede ir el reloj por delante del último informe antes de corregir hacia atrás. */
  static readonly AHEAD_TOLERANCE_MS = 250;

  /**
   * Nuevo dato del reproductor. `mediaMs` = posición informada, `now` = performance.now().
   * Llamarlo en cada fotograma es seguro: solo re-ancla cuando algo cambió.
   */
  update(mediaMs: number, now: number, playing: boolean, rate = 1): void {
    const stateChanged = playing !== this.playing || rate !== this.rate;
    const reportChanged = mediaMs !== this.lastReported;
    if (!stateChanged && !reportChanged) return;

    const estimate = this.time(now);
    this.lastReported = mediaMs;
    const ahead = estimate - mediaMs;

    if (stateChanged || !playing || Math.abs(ahead) >= PlaybackClock.JUMP_MS) {
      // Pausa, reanudación, cambio de velocidad o salto: la posición del video manda.
      this.anchorMedia = mediaMs;
    } else if (ahead > 0 && ahead <= PlaybackClock.AHEAD_TOLERANCE_MS) {
      // El informe llega un poco tarde: se conserva lo extrapolado para no retroceder.
      this.anchorMedia = estimate;
    } else {
      this.anchorMedia = mediaMs;
    }
    this.anchorAt = now;
    this.playing = playing;
    this.rate = rate;
  }

  /** Posición estimada del video ahora mismo (ms). */
  time(now: number): number {
    if (!this.playing) return this.anchorMedia;
    return this.anchorMedia + Math.max(0, now - this.anchorAt) * this.rate;
  }

  /** Tras una búsqueda hecha por la app: fija la posición sin esperar al reproductor. */
  jump(mediaMs: number, now: number): void {
    this.anchorMedia = mediaMs;
    this.anchorAt = now;
    this.lastReported = Number.NaN;
  }
}
