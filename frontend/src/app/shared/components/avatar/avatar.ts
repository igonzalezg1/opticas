import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type Tone = 'soft' | 'accent' | 'onDark';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  /** Sobre fondo claro: listas y encabezados. */
  soft: { bg: 'var(--color-accent-soft)', fg: 'var(--color-accent-strong)' },
  /** Para destacar a la persona (p. ej. la siguiente cita). */
  accent: { bg: 'var(--color-accent)', fg: 'var(--color-on-accent)' },
  /** Sobre `brand`/`brand-strong`. */
  onDark: { bg: 'rgb(255 255 255 / 0.14)', fg: '#ffffff' },
};

/** Tonos pastel para distinguir pacientes en listas largas; cada tinta da 4.5:1 sobre su fondo. */
const PALETTE = [
  { bg: '#FCE4EA', fg: '#9C2449' },
  { bg: '#DDF4E8', fg: '#16694A' },
  { bg: '#ECE6FB', fg: '#5A3EA6' },
  { bg: '#E2F0FD', fg: '#0B5FAD' },
  { bg: '#FDF1CF', fg: '#7F5605' },
  { bg: '#FDE7DA', fg: '#9A3F12' },
] as const;

/** Iniciales de nombre y apellido: "Carlos Méndez" → "CM". */
export function initials(name: string): string {
  const words = name
    .replace(/^(dr|dra)\.?\s+/i, '')
    .trim()
    .split(/\s+/);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/**
 * Círculo con las iniciales de la persona, o su foto si se pasa `photo` (data URL).
 *
 *   <app-avatar [name]="fullName" [size]="48" [colorKey]="patient.id" />
 */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold select-none',
    'aria-hidden': 'true',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'size() * 0.36',
    '[style.background]': 'look().bg',
    '[style.color]': 'look().fg',
  },
  template: `
    @if (photo()) {
      <img [src]="photo()" alt="" class="size-full object-cover" loading="lazy" decoding="async" />
    } @else {
      {{ letters() }}
    }
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(40);
  readonly tone = input<Tone>('soft');
  /** Si se indica (p. ej. el id del paciente), el color sale de la paleta y siempre es el mismo. */
  readonly colorKey = input<number>();
  readonly photo = input<string | null>(null);

  protected readonly letters = computed(() => initials(this.name()));
  protected readonly look = computed(() => {
    const key = this.colorKey();
    return key === undefined ? TONES[this.tone()] : PALETTE[Math.abs(key) % PALETTE.length];
  });
}
