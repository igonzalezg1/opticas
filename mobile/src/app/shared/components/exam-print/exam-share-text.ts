import { t } from '../../../core/i18n/i18n';
import { EyeRx, ExamPrint } from '../../../core/models/clinic';
import { calendarDate, longDate } from '../../../core/utils/dates';
import { addressLine, formatPhone } from '../../../core/utils/mexico';
import { formatAxis, formatDiopter, MEASURES } from '../../../core/utils/prescription';

function eyeLine(key: 'od' | 'os', eye: EyeRx): string {
  const parts = [`${t(`exams.rx.fields.sphere`)} ${formatDiopter(eye.sphere)}`];
  if (eye.cylinder) {
    parts.push(`${t('exams.rx.fields.cylinder')} ${formatDiopter(eye.cylinder)}`);
    parts.push(`${t('exams.rx.fields.axis')} ${formatAxis(eye.axis)}`);
  }
  if (eye.add) parts.push(`${t('exams.rx.fields.add')} ${formatDiopter(eye.add)}`);
  if (eye.prism) {
    const base = eye.prismBase ? ` ${t(`exams.rx.bases.${eye.prismBase}`)}` : '';
    parts.push(`${t('exams.rx.fields.prism')} ${eye.prism}${base}`);
  }
  return `${t(`exams.rx.eyes.${key}`)}: ${parts.join(' · ')}`;
}

/** La receta como texto para compartir: lo que la web imprime en media carta. */
export function examShareText(print: ExamPrint, stateName = ''): string {
  const { optica, branch, patient, prescription } = print;
  const place = addressLine({ ...branch, state: stateName || branch.state });
  const phone = branch.phone ?? optica.phone;
  const measures = MEASURES.filter((key) => prescription[key] !== null).map(
    (key) => `${t(`exams.rx.measures.${key}`)}: ${prescription[key]} mm`
  );
  const blocks: (string | false | null)[] = [
    [optica.name, branch.name, place, phone ? formatPhone(phone) : ''].filter(Boolean).join('\n'),
    [
      t('exams.print.title').toUpperCase(),
      patient.fullName +
        (patient.age !== null ? ` · ${t('exams.print.age', { age: patient.age })}` : ''),
      longDate(print.examinedAt, branch.timezone),
    ].join('\n'),
    [eyeLine('od', prescription.od), eyeLine('os', prescription.os)].join('\n'),
    measures.length > 0 && measures.join('\n'),
    !!print.recommendation && `${t('exams.print.recommendation')}\n${print.recommendation}`,
    !!print.nextExamOn && `${t('exams.print.nextExam')} ${calendarDate(print.nextExamOn)}`,
    print.optometrist?.name ? `${t('exams.print.optometrist')}: ${print.optometrist.name}` : null,
  ];
  return blocks
    .filter((block): block is string => typeof block === 'string' && block !== '')
    .join('\n\n');
}
