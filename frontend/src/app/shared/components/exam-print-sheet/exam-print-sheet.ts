import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { ExamPrint } from '../../../core/models/clinic';
import { mediaUrl } from '../../../core/services/api-client';
import { calendarDate, longDate } from '../../../core/utils/dates';
import { formatAxis, formatDiopter, MEASURES } from '../../../core/utils/prescription';
import { addressLine, formatPhone } from '../../../core/utils/mexico';
import { ZelunkoSeal } from '../zelunko-seal/zelunko-seal';

/**
 * Receta en media carta. En pantalla se ve como la hoja; al imprimir, la hoja es lo único que
 * sale. Los colores son fijos (no cambian con el modo oscuro) porque es papel.
 *
 *   <exam-print-sheet [print]="print()" [stateName]="stateName()" />
 */
@Component({
  selector: 'exam-print-sheet',
  imports: [ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: `
    @media print {
      @page {
        size: 5.5in 8.5in;
        margin: 0;
      }
    }
  `,
  templateUrl: './exam-print-sheet.html',
})
export class ExamPrintSheet {
  protected readonly t = t;
  protected readonly formatDiopter = formatDiopter;
  protected readonly formatAxis = formatAxis;
  protected readonly calendarDate = calendarDate;

  readonly print = input.required<ExamPrint>();
  readonly stateName = input('');

  protected readonly logo = computed(() => mediaUrl(this.print().optica.logo?.url));
  protected readonly eyes = computed(() => {
    const { prescription } = this.print();
    return [
      { key: 'od', eye: prescription.od },
      { key: 'os', eye: prescription.os },
    ] as const;
  });
  protected readonly showAdd = computed(() => {
    const { od, os } = this.print().prescription;
    return !!od.add || !!os.add;
  });
  protected readonly showPrism = computed(() => {
    const { od, os } = this.print().prescription;
    return !!od.prism || !!os.prism;
  });
  protected readonly measures = computed(() => {
    const { prescription } = this.print();
    return MEASURES.filter((key) => prescription[key] !== null).map((key) => ({
      key,
      value: prescription[key] as number,
    }));
  });
  protected readonly place = computed(() => {
    const { branch } = this.print();
    return addressLine({ ...branch, state: this.stateName() || branch.state });
  });
  protected readonly phone = computed(() => {
    const { branch, optica } = this.print();
    const phone = branch.phone ?? optica.phone;
    return phone ? formatPhone(phone) : '';
  });
  protected readonly date = computed(() =>
    longDate(this.print().examinedAt, this.print().branch.timezone),
  );
}
