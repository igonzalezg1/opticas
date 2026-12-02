import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { EyeRx, Prescription } from '../../../core/models/clinic';
import {
  diopterInputText,
  emptyPrescription,
  MEASURES,
  parseDiopter,
  parseWholeNumber,
  prescriptionProblems,
  RxEye,
  RxField,
  RxMeasure,
  RxProblems,
  stepField,
  transposeCylinder,
} from '../../../core/utils/prescription';

type Kind = 'diopter' | 'axis' | 'prism' | 'base' | 'acuity';

interface Column {
  field: RxField;
  kind: Kind;
  main: boolean;
}

const COLUMNS: readonly Column[] = [
  { field: 'sphere', kind: 'diopter', main: true },
  { field: 'cylinder', kind: 'diopter', main: true },
  { field: 'axis', kind: 'axis', main: true },
  { field: 'add', kind: 'diopter', main: true },
  { field: 'prism', kind: 'prism', main: false },
  { field: 'prismBase', kind: 'base', main: false },
  { field: 'acuity', kind: 'acuity', main: false },
];

const EYES: readonly RxEye[] = ['od', 'os'];
const PRISM_BASES = ['up', 'down', 'in', 'out'] as const;
const SIGN_KEYS = new Set(['+', '-', '−']);

const isSignedField = (field: RxField) => field === 'sphere' || field === 'cylinder';

function parseEye(texts: Record<string, string>, eye: RxEye): EyeRx {
  const read = (field: RxField) => texts[`${eye}.${field}`] ?? '';
  const number = (value: number | null) => (value === null || Number.isNaN(value) ? null : value);
  return {
    sphere: number(parseDiopter(read('sphere'))),
    cylinder: number(parseDiopter(read('cylinder'))),
    axis: number(parseWholeNumber(read('axis'))),
    add: number(parseDiopter(read('add'))),
    prism: number(parseDiopter(read('prism'))),
    prismBase: read('prismBase') || null,
    acuity: read('acuity').trim() || null,
  };
}

function parseTexts(texts: Record<string, string>): Prescription {
  const measure = (key: RxMeasure) => {
    const value = parseDiopter(texts[key] ?? '');
    return value === null || Number.isNaN(value) ? null : value;
  };
  return {
    od: parseEye(texts, 'od'),
    os: parseEye(texts, 'os'),
    pdFar: measure('pdFar'),
    pdNear: measure('pdNear'),
    pdRight: measure('pdRight'),
    pdLeft: measure('pdLeft'),
    fittingHeight: measure('fittingHeight'),
  };
}

function textsFrom(rx: Prescription): Record<string, string> {
  const texts: Record<string, string> = {};
  for (const eye of EYES) {
    const side = rx[eye];
    texts[`${eye}.sphere`] = diopterInputText(side.sphere);
    texts[`${eye}.cylinder`] = diopterInputText(side.cylinder);
    texts[`${eye}.axis`] = side.axis === null ? '' : String(side.axis);
    texts[`${eye}.add`] = diopterInputText(side.add);
    texts[`${eye}.prism`] = side.prism ? String(side.prism) : '';
    texts[`${eye}.prismBase`] = side.prismBase ?? '';
    texts[`${eye}.acuity`] = side.acuity ?? '';
  }
  for (const key of MEASURES) texts[key] = rx[key] === null ? '' : String(rx[key]);
  return texts;
}

/**
 * Captura de graduación OD/OI pensada para teclado: el orden de tabulación baja por columnas
 * (esfera OD, esfera OI, cilindro OD…), las flechas suben o bajan en pasos de 0.25 y `+` o `-`
 * fijan el signo explícito.
 *
 *   <exam-rx-input [(value)]="prescription" idPrefix="final" />
 */
@Component({
  selector: 'exam-rx-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './exam-rx-input.html',
})
export class ExamRxInput {
  protected readonly t = t;
  protected readonly eyes = EYES;
  protected readonly measures = MEASURES;
  protected readonly prismBases = PRISM_BASES;

  readonly value = model.required<Prescription>();
  readonly compact = input(false);
  readonly showMeasures = input(true);
  readonly idPrefix = input('rx');
  readonly readonly = input(false);

  protected readonly texts = signal<Record<string, string>>(textsFrom(emptyPrescription()));
  protected readonly columns = computed(() =>
    this.compact() ? COLUMNS.filter((column) => column.main) : COLUMNS,
  );

  protected readonly problems = computed<RxProblems>(() => {
    const problems = prescriptionProblems(this.value());
    for (const [key, text] of Object.entries(this.texts())) {
      const field = key.split('.').pop();
      if (field === 'prismBase' || field === 'acuity' || text.trim() === '') continue;
      const parsed = field === 'axis' ? parseWholeNumber(text) : parseDiopter(text);
      if (Number.isNaN(parsed)) problems[key] = 'format';
    }
    return problems;
  });

  protected readonly problemList = computed(() =>
    Object.entries(this.problems()).map(([key, code]) => {
      const [first, second] = key.split('.');
      const label =
        second === undefined
          ? t(`exams.rx.measures.${first}`)
          : `${t(`exams.rx.eyes.${first}`)} · ${t(`exams.rx.fields.${second}`)}`;
      return t(`exams.rx.problems.${code}`, { field: label });
    }),
  );

  constructor() {
    effect(() => {
      const current = this.value();
      untracked(() => {
        const parsed = JSON.stringify(parseTexts(this.texts()));
        if (parsed !== JSON.stringify(current)) this.texts.set(textsFrom(current));
      });
    });
  }

  protected text(key: string): string {
    return this.texts()[key] ?? '';
  }

  protected invalid(key: string): boolean {
    return this.problems()[key] !== undefined;
  }

  protected inputId(key: string): string {
    return `${this.idPrefix()}-${key.replace('.', '-')}`;
  }

  protected label(eye: RxEye, field: RxField): string {
    return `${t(`exams.rx.fields.${field}`)} ${t(`exams.rx.eyeNames.${eye}`)}`;
  }

  protected setText(key: string, text: string): void {
    this.texts.update((texts) => ({ ...texts, [key]: text }));
    this.value.set(parseTexts(this.texts()));
  }

  protected onKeydown(event: KeyboardEvent, eye: RxEye, column: Column): void {
    const key = `${eye}.${column.field}`;
    const target = event.target as HTMLInputElement;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const direction = event.key === 'ArrowUp' ? 1 : -1;
      const parsed =
        column.kind === 'axis' ? parseWholeNumber(this.text(key)) : parseDiopter(this.text(key));
      const next = stepField(
        column.field,
        Number.isNaN(parsed) ? null : parsed,
        direction,
        event.shiftKey,
      );
      this.setText(key, this.format(column, next));
      return;
    }
    if (isSignedField(column.field) && SIGN_KEYS.has(event.key) && target.selectionStart) {
      event.preventDefault();
      const digits = this.text(key).replace(/^[+\-−]/, '');
      this.setText(key, `${event.key === '+' ? '+' : '-'}${digits}`);
    }
  }

  protected onBlur(eye: RxEye, column: Column): void {
    const key = `${eye}.${column.field}`;
    const text = this.text(key);
    if (column.kind === 'diopter') {
      const parsed = parseDiopter(text);
      if (parsed !== null && !Number.isNaN(parsed)) this.setText(key, diopterInputText(parsed));
    }
  }

  protected setMeasure(key: RxMeasure, text: string): void {
    this.setText(key, text);
  }

  protected canTranspose(eye: RxEye): boolean {
    const side = this.value()[eye];
    return !!side.cylinder && side.axis !== null;
  }

  protected transpose(eye: RxEye): void {
    const current = this.value();
    const next = { ...current, [eye]: transposeCylinder(current[eye]) };
    this.texts.set(textsFrom(next));
    this.value.set(next);
  }

  private format(column: Column, value: number | null): string {
    if (value === null) return '';
    return column.kind === 'diopter' ? diopterInputText(value) : String(value);
  }
}
