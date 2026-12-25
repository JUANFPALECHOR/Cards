import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { GameFx, shake } from './game-fx';

export type Scene = 'sea' | 'space' | 'show' | 'arena';

/**
 * El mundo de un juego: un escenario animado arriba (`[stage]`) y el tablero de mandos abajo. Tiene
 * sus propios colores, iguales en modo claro y oscuro. `heat` (0–3) lo enciende con la racha.
 */
@Component({
  selector: 'app-game-world',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GameFx],
  host: { '[attr.data-scene]': 'scene()', '[attr.data-heat]': 'heat()' },
  styleUrls: ['./game-world.scss', './scenes.scss'],
  template: `
    <div class="stage">
      <div class="backdrop" aria-hidden="true">
        @switch (scene()) {
          @case ('sea') {
            <span class="sun"></span>
            <span class="cloud"></span><span class="cloud"></span><span class="cloud"></span>
          }
          @case ('space') {
            <span class="stars"></span><span class="stars far"></span> <span class="planet"></span
            ><span class="moon"></span>
            <svg class="city" viewBox="0 0 800 120" preserveAspectRatio="xMidYMax slice">
              <path
                fill="#1b1550"
                d="M0 120V70h40V46h36v30h30V30h44v40h26V54h50v26h34V20h16V8h6v12h18v50h40V50h44v34h30V38h48v36h34V58h40v22h26V28h40v44h36V52h46v26h30V42h40v30h34V60h42v60z"
              />
              <path
                fill="#0f0b33"
                d="M0 120V92h54V74h40v22h50V80h60v20h46V68h38v30h60V84h52v16h44V72h50v26h56V82h48v18h46V70h44v28h54V86h50v14h58v20z"
              />
            </svg>
          }
          @case ('show') {
            <span class="rays"></span>
            <span class="bulbs"></span>
          }
          @case ('arena') {
            <span class="sun"></span>
            <svg class="city" viewBox="0 0 800 160" preserveAspectRatio="xMidYMax slice">
              <path
                fill="#7b2d8e"
                opacity="0.75"
                d="M0 160V96l70-52 60 44 88-76 74 62 60-34 92 60 74-82 82 70 66-42 134 74v40z"
              />
              <path
                fill="#431a6b"
                d="M0 160v-34l90-36 80 30 96-44 90 40 84-30 92 36 86-40 96 38 86-30v70z"
              />
            </svg>
            <span class="embers"></span><span class="embers late"></span>
          }
        }
      </div>
      <ng-content select="[stage]" />
      @if (scene() === 'sea') {
        <div class="waves" aria-hidden="true">
          @for (wave of [0, 1]; track wave) {
            <svg viewBox="0 0 1600 90" preserveAspectRatio="none">
              <path
                d="M0 30Q50 0 100 30T200 30T300 30T400 30T500 30T600 30T700 30T800 30T900 30T1000 30T1100 30T1200 30T1300 30T1400 30T1500 30T1600 30V90H0Z"
              />
            </svg>
          }
        </div>
      }
    </div>
    <div class="panel"><ng-content /></div>
    <app-game-fx />
  `,
})
export class GameWorld {
  readonly scene = input.required<Scene>();
  readonly heat = input(0);
  readonly fx = viewChild.required(GameFx);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  shake(strength?: number): void {
    shake(this.host, strength);
  }

  /** Lleva la partida a la vista (en el celular la portada puede quedar desplazada). */
  reveal(): void {
    const { top, bottom } = this.host.getBoundingClientRect();
    if (top < 64 || bottom > window.innerHeight) this.host.scrollIntoView({ block: 'start' });
  }
}
