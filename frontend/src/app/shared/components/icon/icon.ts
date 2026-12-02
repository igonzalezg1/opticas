import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconDefinition, IconName, ICONS } from './icons.data';

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  templateUrl: './icon.html',
})
export class Icon {
  /** Acepta `string` porque el ícono de cada servicio viene de la base de datos. */
  readonly name = input.required<IconName | (string & {})>();

  protected readonly icon = computed<IconDefinition>(
    () => (ICONS as Record<string, IconDefinition>)[this.name()] ?? ICONS.sparkles,
  );
}
