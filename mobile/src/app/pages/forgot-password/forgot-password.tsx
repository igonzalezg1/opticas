import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../core/services/api';
import { useT } from '../../core/i18n/use-t';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Screen } from '../../shared/components/screen/screen';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, themed, typography } from '../../shared/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Step = 'email' | 'code';

/**
 * Recuperar la contraseña o activar una cuenta nueva: las dos usan el código de 6 dígitos que llega
 * por correo. Provisional hasta que llegue su boceto.
 */
export function ForgotPasswordPage() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'ForgotPassword'>>();
  const toasts = useToasts();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const cleanEmail = email.trim().toLowerCase();
  const emailValid = EMAIL.test(cleanEmail);
  const codeValid = /^\d{6}$/.test(code);
  const passwordValid = password.length >= 8 && password.length <= 72;
  const confirmValid = confirm === password;

  const goTo = (next: Step) => {
    setStep(next);
    setTouched(false);
    setError('');
  };

  const sendCode = () => {
    setTouched(true);
    if (!emailValid || loading) return;
    setLoading(true);
    setError('');
    api
      .forgotPassword(cleanEmail)
      .then(() => {
        toasts.info(t('auth.forgot.sent'));
        goTo('code');
      })
      .catch((reason: unknown) => setError(apiErrorMessage(reason)))
      .finally(() => setLoading(false));
  };

  const save = () => {
    setTouched(true);
    if (!emailValid || !codeValid || !passwordValid || !confirmValid || loading) return;
    setLoading(true);
    setError('');
    api
      .resetPassword(cleanEmail, code, password)
      .then(() => {
        toasts.success(t('auth.forgot.saved'));
        navigation.popTo('Login', { email: cleanEmail });
      })
      .catch((reason: unknown) => {
        setLoading(false);
        setError(apiErrorMessage(reason));
      });
  };

  return (
    <Screen>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {step === 'email' ? (
              <View>
                <AppText variant="h1" accessibilityRole="header">
                  {t('auth.forgot.title')}
                </AppText>
                <AppText style={styles.lead}>{t('auth.forgot.lead')}</AppText>

                <TextField
                  containerStyle={styles.field}
                  label={t('auth.fields.email')}
                  required
                  icon="envelope"
                  placeholder={t('auth.fields.emailPlaceholder')}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="username"
                  returnKeyType="send"
                  value={email}
                  onChangeText={setEmail}
                  onSubmitEditing={sendCode}
                  error={touched && !emailValid && t('auth.fields.emailInvalid')}
                />

                <ErrorNote message={error} style={styles.error} />
                <Button
                  variant="dark"
                  label={loading ? t('auth.forgot.sending') : t('auth.forgot.send')}
                  disabled={loading}
                  onPress={sendCode}
                />
                <Button
                  style={styles.secondary}
                  variant="secondary"
                  label={t('auth.forgot.haveCode')}
                  onPress={() => {
                    setTouched(true);
                    if (emailValid) goTo('code');
                  }}
                />
              </View>
            ) : (
              <View>
                <AppText variant="h1" accessibilityRole="header">
                  {t('auth.forgot.codeTitle')}
                </AppText>
                <AppText style={styles.lead}>
                  {t('auth.forgot.codeLeadBefore')}{' '}
                  <AppText weight="semibold" style={styles.leadStrong}>
                    {cleanEmail}
                  </AppText>
                  . {t('auth.forgot.codeLeadAfter')}
                </AppText>

                <TextField
                  containerStyle={styles.field}
                  label={t('auth.fields.code')}
                  required
                  icon="shield-check"
                  placeholder="000000"
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChangeText={(value) => setCode(value.replace(/\D/g, ''))}
                  error={touched && !codeValid && t('auth.fields.codeInvalid')}
                />
                <TextField
                  containerStyle={styles.field}
                  label={t('auth.forgot.newPassword')}
                  hint={t('auth.fields.passwordHint')}
                  required
                  icon="lock-closed"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  value={password}
                  onChangeText={setPassword}
                  error={touched && !passwordValid && t('auth.fields.passwordInvalid')}
                />
                <TextField
                  containerStyle={styles.field}
                  label={t('auth.forgot.repeatPassword')}
                  required
                  icon="lock-closed"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  value={confirm}
                  onChangeText={setConfirm}
                  onSubmitEditing={save}
                  error={touched && !confirmValid && t('auth.forgot.mismatch')}
                />

                <ErrorNote message={error} style={styles.error} />
                <Button
                  variant="dark"
                  label={loading ? t('common.saving') : t('auth.forgot.savePassword')}
                  disabled={loading}
                  onPress={save}
                />
                <Button
                  style={styles.secondary}
                  variant="ghost"
                  label={t('auth.forgot.changeEmail')}
                  onPress={() => goTo('email')}
                />
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { flexGrow: 1, paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 24 },
    lead: { ...typography.body, marginTop: 8, marginBottom: 28, color: colors.muted },
    leadStrong: { color: colors.text },
    field: { marginBottom: 16 },
    error: { marginBottom: 16 },
    secondary: { marginTop: 12 },
  })
);
