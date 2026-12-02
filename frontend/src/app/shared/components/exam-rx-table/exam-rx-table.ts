import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { Prescription } from '../../../core/models/clinic';
import { formatAxis, formatDiopter, MEASURES } from '../../../core/utils/prescription';

/**
 * Graduación OD/OI de solo lectura, con las columnas que tengan datos.
 *
 *   <exam-rx-table [prescription]="exam.prescription" [large]="true" />
 */
@Component({
  selector: 'exam-rx-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="overflow-x-auto">
      <table class="w-full min-w-[300px] border-collapse tabular-nums">
        <caption class="sr-only">
          {{
            caption()
          }}
        </caption>
        <thead>
          <tr class="over-label">
            <th scope="col" class="w-10 py-2 text-left"></th>
            @for (column of columns(); track column) {
              <th scope="col" class="px-2 py-2 text-right">{{ t('exams.rx.fields.' + column) }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.key) {
            <tr class="border-t border-line">
              <th scope="row" class="py-3 text-left text-sm font-bold text-muted">
                {{ t('exams.rx.eyes.' + row.key) }}
              </th>
              @for (column of columns(); track column) {
                <td
                  class="px-2 py-3 text-right font-semibold"
                  [class]="large() ? 'text-[22px] leading-7' : 'text-[16px]'"
                >
                  {{ cell(row.key, column) }}
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (measures().length) {
      <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        @for (measure of measures(); track measure.key) {
          <div class="flex gap-1.5">
            <dt class="text-muted">{{ t('exams.rx.measures.' + measure.key) }}</dt>
            <dd class="font-semibold tabular-nums">{{ measure.value }} mm</dd>
          </div>
        }
      </dl>
    }
  `,
})
export class ExamRxTable {
  protected readonly t = t;

  readonly prescription = input.required<Prescription>();
  readonly large = input(false);
  readonly caption = input('');

  protected readonly rows = computed(() => [
    { key: 'od' as const, eye: this.prescription().od },
    { key: 'os' as const, eye: this.prescription().os },
  ]);

  protected readonly columns = computed(() => {
    const { od, os } = this.prescription();
    const columns = ['sphere', 'cylinder', 'axis'];
    if (od.add || os.add) columns.push('add');
    if (od.prism || os.prism) columns.push('prism');
    if (od.acuity || os.acuity) columns.push('acuity');
    return columns;
  });

  protected readonly measures = computed(() => {
    const rx = this.prescription();
    return MEASURES.filter((key) => rx[key] !== null).map((key) => ({
      key,
      value: rx[key] as number,
    }));
  });

  protected cell(side: 'od' | 'os', column: string): string {
    const eye = this.prescription()[side];
    switch (column) {
      case 'sphere':
        return formatDiopter(eye.sphere);
      case 'cylinder':
        return eye.cylinder ? formatDiopter(eye.cylinder) : '—';
      case 'axis':
        return eye.cylinder ? formatAxis(eye.axis) : '—';
      case 'add':
        return eye.add ? formatDiopter(eye.add) : '—';
      case 'prism':
        return eye.prism
          ? `${eye.prism}${eye.prismBase ? ` ${t(`exams.rx.bases.${eye.prismBase}`)}` : ''}`
          : '—';
      default:
        return eye.acuity || '—';
    }
  }
}
