import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { hostWidth } from './chart-width';

export interface LineSeries {
  key: string;
  label: string;
  /** Color CSS, p. ej. `var(--color-brand)`. */
  color: string;
  /** Línea punteada: segunda forma de distinguirla además del color. */
  dashed?: boolean;
  values: (number | null)[];
}

const PAD = { top: 12, right: 12, bottom: 24, left: 26 };

/** Ruta de una serie; los huecos (null) cortan la línea. */
function pathOf(points: ([number, number] | null)[]): string {
  let d = '';
  let pen = false;
  for (const point of points) {
    if (!point) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${point[0].toFixed(1)},${point[1].toFixed(1)}`;
    pen = true;
  }
  return d;
}

/**
 * Gráfica de líneas con un solo eje: líneas de 2 px, puntos de 8 px, cuadrícula tenue y una guía
 * vertical en el punto elegido (clic, o flechas izquierda/derecha con el foco en la gráfica).
 *
 *   <app-line-chart [series]="series" [labels]="labels" [max]="10" [ticks]="[0, 5, 10]"
 *     [(selected)]="selected" ariaLabel="Dolor por sesión" />
 */
@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './line-chart.html',
})
export class LineChart {
  readonly series = input.required<LineSeries[]>();
  /** Etiqueta de cada punto del eje X ("S1", "S2"…). */
  readonly labels = input.required<string[]>();
  readonly min = input(0);
  readonly max = input.required<number>();
  /** Marcas del eje Y. */
  readonly ticks = input.required<number[]>();
  readonly height = input(200);
  /** Línea de referencia horizontal, p. ej. la meta. */
  readonly reference = input<{ value: number; label: string }>();
  readonly selected = model<number | null>(null);
  readonly ariaLabel = input.required<string>();

  protected readonly width = hostWidth();
  protected readonly pad = PAD;

  protected readonly view = computed(() => {
    const width = this.width();
    const height = this.height();
    const count = this.labels().length;
    const min = this.min();
    const max = this.max();
    const selected = this.selected();
    const innerW = Math.max(1, width - PAD.left - PAD.right);
    const innerH = height - PAD.top - PAD.bottom;
    const x = (index: number) =>
      PAD.left + (count <= 1 ? innerW / 2 : (index / (count - 1)) * innerW);
    const y = (value: number) => PAD.top + innerH - ((value - min) / (max - min || 1)) * innerH;
    // Con muchas sesiones solo se rotulan algunas.
    const every = Math.max(1, Math.ceil(count / 8));
    const reference = this.reference();
    return {
      right: width - PAD.right,
      bottom: PAD.top + innerH,
      ticks: this.ticks().map((tick) => ({ tick, y: y(tick) })),
      reference: reference ? { label: reference.label, y: y(reference.value) } : null,
      labels: this.labels()
        .map((label, index) => ({ label, index, x: x(index) }))
        .filter(({ index }) => index % every === 0 || index === count - 1),
      guide: selected !== null && selected < count ? x(selected) : null,
      lines: this.series().map((item) => ({
        ...item,
        d: pathOf(item.values.map((v, i) => (v === null ? null : [x(i), y(v)]))),
        dots: item.values
          .map((value, index) => ({ value, index }))
          .filter(({ value, index }) => value !== null && !(count > 14 && index !== selected))
          .map(({ value, index }) => ({ index, cx: x(index), cy: y(value!) })),
        ring:
          selected !== null && item.values[selected] != null
            ? { cx: x(selected), cy: y(item.values[selected]!) }
            : null,
      })),
    };
  });

  protected pick(event: MouseEvent): void {
    const count = this.labels().length;
    if (!count) return;
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const innerW = Math.max(1, this.width() - PAD.left - PAD.right);
    const at = event.clientX - box.left - PAD.left;
    const index = count <= 1 ? 0 : Math.round((at / innerW) * (count - 1));
    this.selected.set(Math.min(count - 1, Math.max(0, index)));
  }

  protected step(delta: number, event: Event): void {
    const count = this.labels().length;
    if (!count) return;
    event.preventDefault();
    const current = this.selected() ?? count - 1;
    this.selected.set(Math.min(count - 1, Math.max(0, current + delta)));
  }
}
