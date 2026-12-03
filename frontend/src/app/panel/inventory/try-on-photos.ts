import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { t } from '../../core/i18n/i18n';
import {
  TRY_ON_VIEWS,
  TryOnImage,
  TryOnPhotoIssue,
  TryOnView,
} from '../../core/models/catalog';
import { Api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../core/utils/format';
import { fileFromInput, readPhoto } from '../../core/utils/pick-photo';
import {
  DEFAULT_FRAME_WIDTH_MM,
  estimatedFrameWidthMm,
  MAX_FRAME_WIDTH_MM,
  MIN_FRAME_WIDTH_MM,
  parseFrameSize,
  parseFrameWidth,
  tryOnIssuesOf,
  TryOnSetup,
} from '../../core/utils/try-on';
import { Icon } from '../../shared/components/icon/icon';
import { TryOn } from '../../shared/components/try-on/try-on';

const CHECKERBOARD =
  'repeating-conic-gradient(var(--color-surface) 0% 25%, var(--color-card) 0% 50%) 50% / 20px 20px';

/**
 * Las dos fotos del probador virtual de un producto: cada una se manda al API en cuanto se
 * elige, y este la acepta (regresa el recorte sin fondo) o explica por qué no sirve.
 */
@Component({
  selector: 'app-try-on-photos',
  imports: [Icon, TryOn],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="sec-try-on" class="h-app-3">{{ t('inventory.tryOn.title') }}</h2>
      <span class="badge" [class]="front() ? 'badge-success' : 'badge-neutral'">
        {{ t(front() ? 'inventory.tryOn.ready' : 'inventory.tryOn.missing') }}
      </span>
    </div>
    <p class="text-small mt-1 text-muted">{{ t('inventory.tryOn.lead') }}</p>

    <div class="mt-4 grid gap-4 sm:grid-cols-2">
      @for (view of views; track view) {
        <div class="overflow-hidden rounded-xl border border-line">
          <div
            class="relative flex aspect-[16/9] items-center justify-center p-4"
            [style.background]="checkerboard"
          >
            @if (cutout(view); as src) {
              <img
                [src]="src"
                [alt]="t('inventory.tryOn.cutoutAlt.' + view, { name: name() })"
                class="max-h-full max-w-full object-contain"
              />
            } @else {
              <svg
                viewBox="0 0 160 60"
                class="w-3/4 text-subtle"
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                stroke-linecap="round"
                aria-hidden="true"
              >
                @if (view === 'front') {
                  <rect x="10" y="12" width="58" height="36" rx="14" />
                  <rect x="92" y="12" width="58" height="36" rx="14" />
                  <path d="M68 24q12-8 24 0M10 22H3M150 22h7" />
                } @else {
                  <rect x="8" y="10" width="8" height="40" rx="3" />
                  <path d="M16 18h104q20 0 32 28" />
                }
              </svg>
            }
            @if (busy() === view) {
              <div
                class="absolute inset-0 flex items-center justify-center gap-2 bg-card/85 text-[15px] font-semibold"
                role="status"
              >
                <span class="spinner"></span>
                {{ t('inventory.tryOn.checking') }}
              </div>
            }
          </div>
          <div class="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
            <div class="min-w-0">
              <p class="text-[15px] font-semibold">{{ t('inventory.tryOn.views.' + view) }}</p>
              <p class="text-[13px] text-muted">
                {{ t(view === 'front' ? 'inventory.tryOn.required' : 'inventory.tryOn.optional') }}
              </p>
            </div>
            @if (canEdit()) {
              <div class="flex shrink-0 items-center gap-1">
                @if (image(view)) {
                  <button
                    type="button"
                    class="icon-btn size-9"
                    [attr.aria-label]="t('inventory.tryOn.remove')"
                    (click)="remove(view)"
                  >
                    <app-icon name="trash" class="size-5" />
                  </button>
                }
                <label
                  class="btn btn-secondary btn-sm cursor-pointer"
                  [class.pointer-events-none]="busy() !== null"
                  [class.opacity-50]="busy() !== null"
                >
                  <app-icon name="camera" class="size-4" />
                  {{ t(image(view) ? 'inventory.tryOn.replace' : 'inventory.tryOn.upload') }}
                  <input
                    type="file"
                    accept="image/*"
                    class="sr-only"
                    (change)="onFile($event, view)"
                  />
                </label>
              </div>
            }
          </div>
          @if (rejected()?.view === view) {
            <div class="note note-danger m-3" role="alert">
              <p class="font-semibold">{{ t('inventory.tryOn.rejectedTitle') }}</p>
              <ul class="mt-1 list-disc space-y-1 pl-5">
                @for (issue of rejected()!.issues; track issue.code) {
                  <li>{{ issue.message }}</li>
                }
              </ul>
            </div>
          }
        </div>
      }
    </div>

    <details class="mt-4 rounded-xl border border-line px-4 py-3" [open]="!front()">
      <summary class="cursor-pointer text-[15px] font-semibold">
        {{ t('inventory.tryOn.guideTitle') }}
      </summary>
      <div class="mt-3 grid gap-4 text-[15px] sm:grid-cols-2">
        @for (view of views; track view) {
          <div>
            <p class="font-semibold">{{ t('inventory.tryOn.views.' + view) }}</p>
            <ul class="mt-1 list-disc space-y-1 pl-5 text-muted">
              @for (line of lines; track line) {
                <li>{{ t('inventory.tryOn.guide.' + view + '.' + line) }}</li>
              }
            </ul>
          </div>
        }
      </div>
      <ul class="mt-3 list-disc space-y-1 pl-5 text-[15px] text-muted">
        @for (line of lines; track line) {
          <li>{{ t('inventory.tryOn.guide.both.' + line) }}</li>
        }
      </ul>
    </details>

    <div class="mt-4 max-w-[360px]">
      <label class="field-label" for="try-on-width">{{ t('inventory.tryOn.frameWidth') }}</label>
      <input
        id="try-on-width"
        class="field"
        [attr.aria-invalid]="widthInvalid()"
        type="text"
        inputmode="numeric"
        maxlength="3"
        [disabled]="!canEdit()"
        [placeholder]="widthFallback()"
        [value]="frameWidth()"
        (input)="frameWidth.set($any($event.target).value)"
        [attr.aria-describedby]="'try-on-width-hint'"
      />
      <p id="try-on-width-hint" [class]="widthInvalid() ? 'field-error' : 'field-hint'">
        {{ widthHint() }}
      </p>
    </div>

    @if (preview(); as setup) {
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" class="btn btn-secondary" (click)="trying.set(true)">
          <app-icon name="face-smile" class="size-5" />
          {{ t('inventory.tryOn.preview') }}
        </button>
        <p class="text-small text-muted">{{ t('inventory.tryOn.previewHint') }}</p>
      </div>
      <app-try-on [open]="trying()" [setup]="setup" [name]="name()" (closed)="trying.set(false)" />
    }
  `,
})
export class TryOnPhotos {
  private readonly api = inject(Api);
  protected readonly t = t;
  protected readonly views = TRY_ON_VIEWS;
  protected readonly lines = [0, 1, 2];
  protected readonly checkerboard = CHECKERBOARD;

  readonly name = input('');
  /** Calibre del producto, para estimar el ancho si no se captura. */
  readonly size = input('');
  readonly canEdit = input(true);
  readonly front = model<TryOnImage | null>(null);
  readonly side = model<TryOnImage | null>(null);
  /** Ancho del frente tal como se escribe; se valida con `parseFrameWidth`. */
  readonly frameWidth = model('');

  protected readonly busy = signal<TryOnView | null>(null);
  protected readonly rejected = signal<{ view: TryOnView; issues: TryOnPhotoIssue[] } | null>(
    null,
  );
  protected readonly trying = signal(false);

  protected readonly widthInvalid = computed(
    () => parseFrameWidth(this.frameWidth()) === undefined,
  );
  protected readonly widthFallback = computed(() =>
    String(estimatedFrameWidthMm(this.size()) ?? DEFAULT_FRAME_WIDTH_MM),
  );
  protected readonly widthHint = computed(() => {
    if (this.widthInvalid()) {
      return t('inventory.tryOn.frameWidthError', {
        min: MIN_FRAME_WIDTH_MM,
        max: MAX_FRAME_WIDTH_MM,
      });
    }
    if (this.frameWidth().trim()) return t('inventory.tryOn.frameWidthHint');
    const estimated = estimatedFrameWidthMm(this.size());
    return `${t('inventory.tryOn.frameWidthHint')} ${
      estimated
        ? t('inventory.tryOn.frameWidthEstimated', { width: estimated })
        : t('inventory.tryOn.frameWidthDefault', { width: DEFAULT_FRAME_WIDTH_MM })
    }`;
  });

  protected readonly preview = computed<TryOnSetup | null>(() => {
    const front = this.front();
    if (!front) return null;
    const side = this.side();
    const estimated = estimatedFrameWidthMm(this.size());
    return {
      frontId: front.id,
      sideId: side?.id ?? null,
      hingeY: side?.hingeY ?? 0.5,
      frameWidthMm:
        parseFrameWidth(this.frameWidth()) ?? estimated ?? DEFAULT_FRAME_WIDTH_MM,
      templeLengthMm: parseFrameSize(this.size())?.temple ?? 140,
      approximate: false,
    };
  });

  protected image(view: TryOnView): TryOnImage | null {
    return view === 'front' ? this.front() : this.side();
  }

  protected cutout(view: TryOnView): string | null {
    return mediaUrl(this.image(view)?.url);
  }

  protected remove(view: TryOnView): void {
    (view === 'front' ? this.front : this.side).set(null);
    this.rejected.set(null);
  }

  protected async onFile(event: Event, view: TryOnView): Promise<void> {
    const file = fileFromInput(event);
    if (!file || this.busy()) return;
    this.busy.set(view);
    this.rejected.set(null);
    try {
      const photo = await readPhoto(file, 2000, 0.9);
      const stored = await this.api.uploadTryOnImage(photo.base64, view);
      (view === 'front' ? this.front : this.side).set(stored);
    } catch (reason) {
      const issues =
        apiErrorCode(reason) === 'TRY_ON_PHOTO_REJECTED'
          ? tryOnIssuesOf(apiErrorBody(reason))
          : [];
      this.rejected.set({
        view,
        issues: issues.length ? issues : [{ code: 'ERROR', message: apiErrorMessage(reason) }],
      });
    } finally {
      this.busy.set(null);
    }
  }
}
