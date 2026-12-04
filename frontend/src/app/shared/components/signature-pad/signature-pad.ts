import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { Signature } from '../../../core/models/clinic';
import { Icon } from '../icon/icon';

const HEIGHT = 180;
const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Recuadro para firmar con el dedo, el lápiz o el ratón. Guarda los trazos como un path SVG,
 * ligero y nítido.
 *
 *   <app-signature-pad [(value)]="signature" />
 */
@Component({
  selector: 'app-signature-pad',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      #pad
      class="relative h-[180px] touch-none overflow-hidden rounded-2xl border bg-white select-none"
      [class]="invalid() && empty() ? 'border-danger' : 'border-line-strong'"
      role="img"
      [attr.aria-label]="t('patients.form.signaturePad.label')"
      (pointerdown)="start($event)"
      (pointermove)="move($event)"
      (pointerup)="finish()"
      (pointercancel)="finish()"
    >
      <svg class="pointer-events-none absolute inset-0 size-full">
        @if (value(); as signature) {
          <path [attr.d]="signature.path" class="stroke" />
        }
        @if (live()) {
          <path [attr.d]="live()" class="stroke" />
        }
      </svg>

      @if (empty()) {
        <p
          class="pointer-events-none absolute inset-0 flex items-center justify-center text-[#8f89a8]"
        >
          {{ t('patients.form.signaturePad.placeholder') }}
        </p>
      }
      <div class="pointer-events-none absolute right-6 bottom-10 left-6 h-px bg-[#e6e3f0]"></div>

      @if (value()) {
        <button
          type="button"
          class="absolute top-2.5 right-2.5 flex cursor-pointer items-center gap-1 rounded-full border border-[#e6e3f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#15102b] hover:bg-[#f6f5fa]"
          [attr.aria-label]="t('patients.form.signaturePad.clearLabel')"
          (pointerdown)="$event.stopPropagation()"
          (click)="value.set(null)"
        >
          <app-icon name="x-mark" class="size-3.5" />
          {{ t('patients.form.signaturePad.clear') }}
        </button>
      }
    </div>
  `,
  // El recuadro es papel: blanco con tinta oscura también en el tema oscuro.
  styles: `
    .stroke {
      fill: none;
      stroke: #15102b;
      stroke-width: 2.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class SignaturePad {
  protected readonly t = t;
  readonly value = model<Signature | null>(null);
  readonly invalid = input(false);

  private readonly pad = viewChild.required<ElementRef<HTMLElement>>('pad');
  /** Trazo en curso: se dibuja en vivo y al soltar se suma a la firma. */
  protected readonly live = signal('');
  protected readonly empty = computed(() => !this.value() && !this.live());

  private point(event: PointerEvent): [number, number] {
    const box = this.pad().nativeElement.getBoundingClientRect();
    const x = Math.min(Math.max(event.clientX - box.left, 0), box.width);
    const y = Math.min(Math.max(event.clientY - box.top, 0), HEIGHT);
    return [round(x), round(y)];
  }

  protected start(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    this.pad().nativeElement.setPointerCapture(event.pointerId);
    const [x, y] = this.point(event);
    this.live.set(`M${x} ${y}`);
  }

  protected move(event: PointerEvent): void {
    if (!this.live()) return;
    const [x, y] = this.point(event);
    this.live.update((path) => `${path} L${x} ${y}`);
  }

  protected finish(): void {
    const stroke = this.live();
    if (!stroke) return;
    this.live.set('');
    // Un toque sin arrastrar no cuenta como trazo.
    if (!stroke.includes('L')) return;
    const current = this.value();
    this.value.set({
      path: current ? `${current.path} ${stroke}` : stroke,
      // Si la ventana cambió de tamaño entre trazos, se conserva el ancho mayor.
      width: Math.max(current?.width ?? 0, Math.round(this.pad().nativeElement.clientWidth)),
      height: HEIGHT,
    });
  }
}
