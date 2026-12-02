import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { EyeRx, Prescription } from '../../../core/models/money';
import { parseNumber, prescriptionProblem } from '../../../core/utils/sales';

type EyeKey = 'od' | 'os';
type EyeField = 'sphere' | 'cylinder' | 'axis' | 'add';
type DistanceKey = 'pdFar' | 'pdNear' | 'pdRight' | 'pdLeft' | 'fittingHeight';

const EYE_FIELDS: { key: EyeField; step: string; min: string; max: string }[] = [
  { key: 'sphere', step: '0.25', min: '-30', max: '30' },
  { key: 'cylinder', step: '0.25', min: '-15', max: '15' },
  { key: 'axis', step: '1', min: '0', max: '180' },
  { key: 'add', step: '0.25', min: '0', max: '5' },
];

const DISTANCES: DistanceKey[] = ['pdFar', 'pdNear', 'pdRight', 'pdLeft', 'fittingHeight'];

/** Captura de la graduación: esfera, cilindro, eje y adición por ojo, y distancias interpupilares. */
@Component({
  selector: 'app-rx-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './rx-editor.html',
})
export class RxEditor {
  protected readonly t = t;
  protected readonly eyeFields = EYE_FIELDS;
  protected readonly distances = DISTANCES;
  protected readonly eyes: EyeKey[] = ['od', 'os'];

  readonly rx = model.required<Prescription>();
  readonly idPrefix = input('rx');

  protected readonly problem = computed(() => prescriptionProblem(this.rx()));

  protected eyeValue(eye: EyeKey, field: EyeField): string {
    const value = this.rx()[eye][field];
    return value === null || value === undefined ? '' : String(value);
  }

  protected distanceValue(key: DistanceKey): string {
    const value = this.rx()[key];
    return value === null || value === undefined ? '' : String(value);
  }

  protected setEye(eye: EyeKey, field: EyeField, event: Event): void {
    const value = parseNumber((event.target as HTMLInputElement).value);
    const next: EyeRx = { ...this.rx()[eye], [field]: value };
    this.rx.set({ ...this.rx(), [eye]: next });
  }

  protected setDistance(key: DistanceKey, event: Event): void {
    this.rx.set({ ...this.rx(), [key]: parseNumber((event.target as HTMLInputElement).value) });
  }
}
