import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import {
  OFFSET_LIMIT_MS,
  VideoCandidate,
  formatDuration,
  formatOffset,
  parseYoutubeId,
} from '../../domain/song';

/** Diferencia de duración a partir de la cual se sugiere compensar (p. ej. una intro del video). */
const DURATION_HINT_MS = 2500;

/**
 * Ajustes de sincronización: desfase de la letra (fino o tocando la línea cuando empieza) y
 * elección del video. No guarda nada: emite los cambios y la página decide.
 */
@Component({
  selector: 'app-sync-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Icon],
  templateUrl: './sync-panel.html',
  styleUrl: './sync-panel.scss',
})
export class SyncPanel {
  readonly offsetMs = input.required<number>();
  readonly calibrating = input(false);
  readonly synced = input(true);
  readonly songDurationMs = input<number | null>(null);
  readonly videoDurationMs = input<number | null>(null);
  readonly candidates = input<readonly VideoCandidate[]>([]);
  readonly videoId = input<string | null>(null);
  readonly refreshing = input(false);

  readonly offsetChange = output<number>();
  readonly calibratingChange = output<boolean>();
  readonly videoChange = output<string>();
  readonly refreshVideos = output<void>();

  protected readonly link = signal('');
  protected readonly linkError = signal<string | null>(null);
  protected readonly offsetText = computed(() => formatOffset(this.offsetMs()));
  protected readonly duration = formatDuration;

  /** El video dura distinto que la versión de la letra (probable intro o final distinto). */
  protected readonly durationDelta = computed(() => {
    const song = this.songDurationMs();
    const video = this.videoDurationMs();
    if (!song || !video) return null;
    const delta = video - song;
    return Math.abs(delta) >= DURATION_HINT_MS ? Math.round(delta / 250) * 250 : null;
  });
  protected readonly deltaText = computed(() => {
    const delta = this.durationDelta();
    return delta === null ? '' : formatOffset(Math.abs(delta)).replace('+', '');
  });

  protected nudge(deltaMs: number): void {
    const next = Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, this.offsetMs() + deltaMs));
    this.offsetChange.emit(next);
  }

  protected applyDelta(): void {
    const delta = this.durationDelta();
    if (delta !== null) this.offsetChange.emit(Math.max(0, delta));
  }

  protected onLinkInput(event: Event): void {
    this.link.set((event.target as HTMLInputElement).value);
    this.linkError.set(null);
  }

  protected useLink(event: Event): void {
    event.preventDefault();
    const id = parseYoutubeId(this.link());
    if (!id) {
      this.linkError.set('Pega un enlace de YouTube válido (youtube.com/watch?v=… o youtu.be/…).');
      return;
    }
    this.link.set('');
    this.videoChange.emit(id);
  }
}
