import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { product } from '../../core/product/product';
import { Logo } from '../../shared/components/logo/logo';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

@Component({
  selector: 'app-public-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, Logo, ZelunkoSeal],
  templateUrl: './public-layout.html',
  host: { '(window:scroll)': 'onScroll()' },
})
export class PublicLayout {
  protected readonly product = product;
  protected readonly year = new Date().getFullYear();
  protected readonly overHero = signal(true);

  protected readonly links = [
    { fragment: 'funciones', label: 'Funciones' },
    { fragment: 'flujo', label: 'Cómo funciona' },
    { fragment: 'mexico', label: 'Para todo México' },
  ];

  protected onScroll(): void {
    this.overHero.set(window.scrollY < 24);
  }
}
