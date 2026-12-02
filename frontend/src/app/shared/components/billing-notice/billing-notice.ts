import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BannerTone } from '../../../core/utils/billing';
import { Icon } from '../icon/icon';

const ICONS: Record<BannerTone, string> = {
  info: 'information-circle',
  warning: 'clock',
  danger: 'exclamation-triangle',
};

/**
 * Aviso del estado del plan: prueba por terminar, cobro fallido, cancelado o vencido. Se le pasa
 * lo que regresa `billingNotice(status)`. Con `link` todo el aviso lleva a esa ruta.
 *
 *   @if (notice(); as n) { <app-billing-notice [notice]="n" link="/panel/billing" /> }
 */
@Component({
  selector: 'app-billing-notice',
  imports: [NgTemplateOutlet, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ng-template #body>
      <app-icon [name]="icons[notice().tone]" class="size-5" />
      <span class="min-w-0 flex-1">
        <span class="block font-semibold">{{ notice().title }}</span>
        <span class="mt-0.5 block text-[13px] font-medium text-fg">{{ notice().body }}</span>
      </span>
    </ng-template>
    @if (link(); as to) {
      <a
        [routerLink]="to"
        class="note items-center rounded-2xl transition-opacity duration-150 hover:opacity-80"
        [class]="'note-' + notice().tone"
      >
        <ng-container [ngTemplateOutlet]="body" />
        <app-icon name="chevron-right" class="size-[18px]" />
      </a>
    } @else {
      <div class="note items-center rounded-2xl" [class]="'note-' + notice().tone">
        <ng-container [ngTemplateOutlet]="body" />
      </div>
    }
  `,
})
export class BillingNotice {
  readonly notice = input.required<{ tone: BannerTone; title: string; body: string }>();
  readonly link = input<string>();
  protected readonly icons = ICONS;
}
