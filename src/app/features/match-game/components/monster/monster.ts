import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Monster } from '../../domain/monsters';

export type MonsterState = 'idle' | 'hurt' | 'attack' | 'dead';

/** Dibujo del monstruo. `turn` repite el golpe aunque el estado sea el mismo. */
@Component({
  selector: 'app-monster',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[attr.data-state]': 'state()' },
  styleUrl: './monster.scss',
  template: `
    @for (key of [state() + turn()]; track key) {
      <svg viewBox="-10 -10 220 212">
        <path [attr.d]="look().limbs" [attr.fill]="look().dark" />
        <path [attr.d]="look().body" [attr.fill]="look().color" />
        <ellipse cx="100" cy="188" rx="64" ry="16" [attr.fill]="look().dark" opacity="0.35" />
        @for (eye of look().eyes; track $index) {
          <g [attr.transform]="'translate(' + eye.x + ' ' + eye.y + ') scale(' + eye.r / 20 + ')'">
            @if (state() === 'hurt' || state() === 'dead') {
              <path class="line" d="M-11 -10L11 10M11 -10L-11 10" />
            } @else {
              <circle r="20" fill="#fff" />
              <circle class="pupil" r="9" fill="#1a0932" />
              <path [attr.fill]="look().dark" d="M-22 -4C-18 -26 18 -26 22 -4L0 -8Z" />
            }
          </g>
        }
        <g [attr.transform]="'translate(100 ' + look().mouth.y + ')'">
          @if (state() === 'hurt' || state() === 'dead') {
            <ellipse [attr.rx]="half() * 0.4" ry="13" fill="#3d0820" />
          } @else {
            <g class="jaw">
              <path [attr.d]="mouth()" fill="#3d0820" />
              <path [attr.d]="teeth()" fill="#fff" />
            </g>
          }
        </g>
      </svg>
    }
  `,
})
export class MonsterArt {
  readonly look = input.required<Monster>();
  readonly state = input<MonsterState>('idle');
  readonly turn = input(0);

  protected readonly half = computed(() => this.look().mouth.width / 2);
  protected readonly mouth = computed(() => {
    const half = this.half();
    return `M${-half} -8Q0 6 ${half} -8Q${half * 0.8} 30 0 32Q${-half * 0.8} 30 ${-half} -8Z`;
  });
  protected readonly teeth = computed(() => {
    const half = this.half();
    const tooth = (x: number) => `M${x - 7} -3L${x} 13L${x + 7} -3Z`;
    return [-0.6, -0.2, 0.2, 0.6].map((x) => tooth(x * half)).join('');
  });
}
