import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { ProductImage } from '../../../core/models/catalog';
import { mediaUrl } from '../../../core/services/api-client';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-product-gallery',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-surface">
      @if (current(); as src) {
        <img [src]="src" [alt]="alt()" class="size-full object-cover" />
      } @else {
        <div class="flex size-full items-center justify-center text-subtle">
          <app-icon name="photo" class="size-14" />
        </div>
      }
    </div>
    @if (images().length > 1) {
      <ul class="mt-3 flex gap-2 overflow-x-auto" [attr.aria-label]="t('portal.gallery.label')">
        @for (image of images(); track image.id; let index = $index) {
          <li class="shrink-0">
            <button
              type="button"
              class="block size-16 cursor-pointer overflow-hidden rounded-xl border-2 bg-surface transition-colors duration-150"
              [class]="
                index === selected()
                  ? 'border-brand'
                  : 'border-transparent hover:border-line-strong'
              "
              [attr.aria-label]="t('portal.gallery.show', { number: index + 1 })"
              [attr.aria-current]="index === selected()"
              (click)="selected.set(index)"
            >
              <img [src]="url(image)" alt="" class="size-full object-cover" loading="lazy" />
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class ProductGallery {
  protected readonly t = t;

  readonly images = input.required<ProductImage[]>();
  readonly alt = input('');

  protected readonly selected = signal(0);
  protected readonly current = computed(() => {
    const images = this.images();
    return mediaUrl(images[Math.min(this.selected(), images.length - 1)]?.url);
  });

  protected url(image: ProductImage): string | null {
    return mediaUrl(image.url);
  }
}
