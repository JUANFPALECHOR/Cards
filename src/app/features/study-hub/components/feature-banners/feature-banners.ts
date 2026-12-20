import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';

/** Las dos novedades de Estudiar: Historia con tus palabras y Música con letra. */
@Component({
  selector: 'app-feature-banners',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './feature-banners.html',
  styleUrl: './feature-banners.scss',
})
export class FeatureBanners {}
