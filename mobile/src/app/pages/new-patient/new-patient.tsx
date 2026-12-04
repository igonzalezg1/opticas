import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { AppText } from '../../shared/components/app-text/app-text';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { PatientForm } from '../../shared/components/patient-form/patient-form';
import { Screen } from '../../shared/components/screen/screen';
import { colors, gutter, themed } from '../../shared/theme';

/** Alta de paciente. */
export function NewPatientPage() {
  const t = useT();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [signing, setSigning] = useState(false);

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('patients.new')} />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!signing}
          >
            <View style={styles.lead}>
              <AppText style={styles.muted}>{t('patients.newLead')}</AppText>
            </View>
            <PatientForm
              onSaved={(patient) => {
                toasts.success(t('patients.created'));
                navigation.replace('Patient', { id: patient.id });
              }}
              onCancel={() => navigation.goBack()}
              onOpenPatient={(id) => navigation.replace('Patient', { id })}
              onSigning={setSigning}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 48, gap: 20 },
    lead: { gap: 4 },
    muted: { color: colors.muted },
  })
);
