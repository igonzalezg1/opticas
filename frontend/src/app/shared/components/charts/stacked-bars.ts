import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { hostWidth } from './chart-width';

export interface StackPart {
  key: string;
  /** Color CSS. */
  color: string;
}

const LABEL_H = 18;

/** Columnas apiladas con 2 px de separación entre partes y extremo redondeado. */
@Component({
  selector: 'app-stacked-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full',
    role: 'img',
    '[attr.aria-label]': 'ariaLabel()',
    '[style.height.px]': 'height()',
  },
  template: `
    @if (width()) {
      <svg [attr.width]="width()" [attr.height]="height()" class="block" aria-hidden="true">
        @for (column of view(); track $index) {
          @for (rect of column.rects; track rect.key) {
            <rect
              [attr.x]="rect.x"
              [attr.y]="rect.y"
              [attr.width]="rect.width"
              [attr.height]="rect.height"
              rx="3"
              [attr.fill]="rect.color"
            />
          }
          @if (column.label !== null) {
            <text
              [attr.x]="column.cx"
              [attr.y]="height() - 4"
              font-size="10"
              font-weight="500"
              fill="var(--color-subtle)"
              text-anchor="middle"
            >
              {{ column.label }}
            </text>
          }
        }
      </svg>
    }
  `,
})
export class StackedBars {
  readonly parts = input.required<StackPart[]>();
  /** Una columna por elemento: su etiqueta y cuánto aporta cada parte. */
  readonly columns = input.required<{ label: string; values: Record<string, number> }[]>();
  readonly height = input(120);
  readonly ariaLabel = input.required<string>();

  protected readonly width = hostWidth();

  protected readonly view = computed(() => {
    const parts = this.parts();
    const columns = this.columns();
    const max = Math.max(
      1,
      ...columns.map((c) => parts.reduce((sum, p) => sum + (c.values[p.key] ?? 0), 0)),
    );
    const slot = columns.length ? this.width() / columns.length : 0;
    const bar = Math.min(22, slot * 0.6);
    const innerH = this.height() - LABEL_H;
    const every = Math.max(1, Math.ceil(columns.length / 10));
    return columns.map((column, index) => {
      let top = innerH;
      const cx = slot * index + slot / 2;
      const rects = parts.flatMap((part) => {
        const value = column.values[part.key] ?? 0;
        if (!value) return [];
        const h = (value / max) * (innerH - 4);
        top -= h;
        return [
          {
            key: part.key,
            color: part.color,
            x: cx - bar / 2,
            y: top,
            width: bar,
            height: Math.max(1, h - 2),
          },
        ];
      });
      return {
        cx,
        rects,
        label: index % every === 0 || index === columns.length - 1 ? column.label : null,
      };
    });
  });
}
