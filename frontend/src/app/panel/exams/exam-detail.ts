import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Exam, ExamPrint } from '../../core/models/clinic';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { ClinicApi } from '../../core/services/clinic-api';
import { canEditExams } from '../../core/utils/clinic';
import { calendarDate, longDate } from '../../core/utils/dates';
import { apiErrorMessage } from '../../core/utils/format';
import { sectionsFor } from '../../core/utils/sections';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { ExamPrintSheet } from '../../shared/components/exam-print-sheet/exam-print-sheet';
import { ExamRxTable } from '../../shared/components/exam-rx-table/exam-rx-table';
import { Icon } from '../../shared/components/icon/icon';
import { Segmented, SegmentedOption } from '../../shared/components/segmented/segmented';

type Tab = 'exam' | 'rx';

const ACUITY_ROWS = [
  'odUncorrected',
  'osUncorrected',
  'odCorrected',
  'osCorrected',
  'bothCorrected',
  'near',
] as const;

/** Examen de la vista: consulta, receta lista para imprimir y salto a la venta. */
@Component({
  selector: 'app-exam-detail',
  imports: [RouterLink, ErrorNote, ExamPrintSheet, ExamRxTable, Icon, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './exam-detail.html',
})
export class ExamDetailPage {
  private readonly api = inject(ClinicApi);
  private readonly catalog = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly t = t;
  protected readonly calendarDate = calendarDate;

  readonly id = input.required<string>();

  protected readonly exam = signal<Exam | null>(null);
  protected readonly print = signal<ExamPrint | null>(null);
  protected readonly stateName = signal('');
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly tab = signal<Tab | null>('exam');

  protected readonly tabs = computed<SegmentedOption<Tab>[]>(() => [
    { value: 'exam', label: t('exams.detail.tabs.exam') },
    { value: 'rx', label: t('exams.detail.tabs.rx') },
  ]);

  protected readonly canEdit = computed(() => canEditExams(this.auth.user()?.role));
  protected readonly canSell = computed(() =>
    sectionsFor(this.auth.user()?.role).some((section) => section.path === '/panel/sales'),
  );

  protected readonly timezone = computed(
    () => this.print()?.branch.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  protected readonly examDate = computed(() => {
    const exam = this.exam();
    return exam ? longDate(exam.examinedAt, this.timezone()) : '';
  });

  protected readonly acuity = computed(() => {
    const acuity = this.exam()?.acuity ?? {};
    return ACUITY_ROWS.filter((key) => !!acuity[key]).map((key) => ({
      key,
      value: acuity[key] as string,
    }));
  });

  protected readonly keratometry = computed(() => {
    const value = this.exam()?.keratometry;
    if (!value) return [];
    const rows = [
      { eye: 'od', k1: value.odK1, k2: value.odK2, axis: value.odAxis },
      { eye: 'os', k1: value.osK1, k2: value.osK2, axis: value.osAxis },
    ];
    return rows.filter((row) => row.k1 != null || row.k2 != null || row.axis != null);
  });

  protected readonly lensEyes = computed(() => {
    const lens = this.exam()?.contactLens;
    if (!lens) return [];
    return [
      { eye: 'od' as const, data: lens.od },
      { eye: 'os' as const, data: lens.os },
    ].filter(({ data }) => Object.values(data).some((item) => item !== null && item !== undefined));
  });

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => void this.load(id));
    });
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [exam, print, states] = await Promise.all([
        this.api.exam(id),
        this.api.examPrint(id),
        this.catalog.states().catch(() => []),
      ]);
      this.exam.set(exam);
      this.print.set(print);
      this.stateName.set(states.find((state) => state.code === print.branch.state)?.name ?? '');
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected printRx(): void {
    window.print();
  }
}
