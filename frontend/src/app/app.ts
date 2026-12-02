import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { t } from './core/i18n/i18n';
import { Toasts } from './core/services/toast';
import { Icon } from './shared/components/icon/icon';

/** Raíz: la ruta activa (sitio público o sistema) y los avisos, que se ven en ambos. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  protected readonly toasts = inject(Toasts);
  protected readonly t = t;

  constructor() {
    const url = toSignal(
      inject(Router).events.pipe(
        filter((event) => event instanceof NavigationEnd),
        map((event) => event.urlAfterRedirects),
      ),
      { initialValue: '/' },
    );
    // El canonical de index.html apunta al inicio; se ajusta a cada ruta, sin query ni hash.
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    effect(() => {
      canonical?.setAttribute('href', `https://nitido.zelunko.com${url().split(/[?#]/)[0]}`);
    });
  }
}
