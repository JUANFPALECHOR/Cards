import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { CatMascot } from '../../../../shared/ui/molecules/cat-mascot/cat-mascot';
import { CatMood } from '../../../../shared/ui/molecules/cat-mascot/cat-poses';
import { NextStep } from '../../../study-hub/domain/next-step';

const MOODS: Record<NextStep['kind'], CatMood> = {
  'add-words': 'reading',
  due: 'idle',
  difficult: 'angry',
  new: 'reading',
  play: 'singing',
  done: 'sleeping',
};

/** Tarjeta principal de Inicio: lo más útil que se puede hacer ahora, con la mascota. */
@Component({
  selector: 'app-home-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, CatMascot, Icon],
  templateUrl: './home-hero.html',
  styleUrl: './home-hero.scss',
})
export class HomeHero {
  readonly step = input.required<NextStep>();
  protected readonly mood = computed(() => MOODS[this.step().kind]);
}
