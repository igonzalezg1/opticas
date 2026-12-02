import { StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { ExamPrint } from '../../../core/models/clinic';
import { calendarDate, longDate } from '../../../core/utils/dates';
import { addressLine, formatPhone } from '../../../core/utils/mexico';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Card } from '../card/card';
import { ExamRxTable } from '../exam-rx-table/exam-rx-table';

interface Props {
  print: ExamPrint;
  stateName?: string;
}

/** Vista previa de la receta: lo mismo que se comparte como texto. */
export function ExamPrintPreview({ print, stateName = '' }: Props) {
  const t = useT();
  const { optica, branch, patient } = print;
  const place = addressLine({ ...branch, state: stateName || branch.state });
  const phone = branch.phone ?? optica.phone;

  return (
    <Card style={styles.sheet} accessibilityLabel={t('exams.print.sheetLabel')}>
      <View style={styles.header}>
        <AppText variant="h3">{optica.name}</AppText>
        <AppText style={styles.muted}>{branch.name}</AppText>
        {place ? (
          <AppText variant="small" style={styles.muted}>
            {place}
          </AppText>
        ) : null}
        {phone ? (
          <AppText variant="small" style={styles.muted}>
            {formatPhone(phone)}
          </AppText>
        ) : null}
      </View>
      <View>
        <AppText variant="overline" style={styles.muted}>
          {t('exams.print.title')}
        </AppText>
        <AppText variant="h3">{patient.fullName}</AppText>
        {patient.age !== null ? (
          <AppText style={styles.muted}>{t('exams.print.age', { age: patient.age })}</AppText>
        ) : null}
        <AppText style={styles.muted}>{longDate(print.examinedAt, branch.timezone)}</AppText>
      </View>
      <ExamRxTable prescription={print.prescription} large caption={t('exams.print.tableLabel')} />
      {print.recommendation ? (
        <View style={styles.block}>
          <AppText variant="overline" style={styles.muted}>
            {t('exams.print.recommendation')}
          </AppText>
          <AppText>{print.recommendation}</AppText>
        </View>
      ) : null}
      {print.nextExamOn ? (
        <AppText>
          <AppText style={styles.muted}>{t('exams.print.nextExam')} </AppText>
          <AppText weight="semibold">{calendarDate(print.nextExamOn)}</AppText>
        </AppText>
      ) : null}
      <View style={styles.signature}>
        <AppText weight="semibold">
          {print.optometrist?.name ?? t('exams.print.optometrist')}
        </AppText>
        <AppText variant="small" style={styles.muted}>
          {t('exams.print.signature')}
        </AppText>
      </View>
    </Card>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    sheet: { gap: 16 },
    header: { gap: 2, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
    block: { gap: 4 },
    muted: { color: colors.muted },
    signature: {
      alignSelf: 'flex-end',
      alignItems: 'center',
      minWidth: 180,
      borderTopWidth: 1,
      borderTopColor: colors.text,
      paddingTop: 6,
      marginTop: 16,
    },
  })
);
