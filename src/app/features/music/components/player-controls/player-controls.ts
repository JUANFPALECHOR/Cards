import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { MusicPlayer } from '../../state/music-player';

const SPEEDS = [0.5, 0.75, 1] as const;

/** Controles del reproductor: retroceder, reproducir/pausar, adelantar, velocidad y extras. */
@Component({
  selector: 'app-player-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './player-controls.html',
  styleUrl: './player-controls.scss',
  host: { role: 'toolbar', 'aria-label': 'Controles de reproducción' },
})
export class PlayerControls {
  /** El reproductor lo provee la página. */
  protected readonly player = inject(MusicPlayer);

  readonly synced = input(true);
  readonly looping = input(false);
  readonly settingsOpen = input(false);

  readonly toggleLoop = output<void>();
  readonly toggleSettings = output<void>();

  protected readonly speeds = SPEEDS;

  protected speedLabel(speed: number): string {
    return `${speed.toString().replace('.', ',')}×`;
  }
}
