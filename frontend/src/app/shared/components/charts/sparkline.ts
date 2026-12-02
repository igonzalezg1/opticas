import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Tendencia mínima para listas: sin ejes, con el último punto marcado. */
@Component({
  selector: 'app-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex', 'aria-hidden': 'true' },
  template: `
    @if (shape(); as s) {
      <svg [attr.width]="width()" [attr.height]="height()">
        <polyline
          [attr.points]="s.points"
          [attr.stroke]="color()"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
          fill="none"
        />
        <circle [attr.cx]="s.x" [attr.cy]="s.y" r="3" [attr.fill]="color()" />
      </svg>
    }
  `,
})
export class Sparkline {
  readonly values = input.required<number[]>();
  readonly width = input(64);
  readonly height = input(24);
  readonly max = input(10);
  readonly color = input('var(--color-accent)');

  protected readonly shape = computed(() => {
    const values = this.values();
    if (values.length < 2) return null;
    const pad = 3;
    const x = (i: number) => pad + (i / (values.length - 1)) * (this.width() - pad * 2);
    const y = (v: number) => pad + (1 - v / this.max()) * (this.height() - pad * 2);
    const last = values.length - 1;
    return {
      points: values.map((v, i) => `${x(i)},${y(v)}`).join(' '),
      x: x(last),
      y: y(values[last]),
    };
  });
}
