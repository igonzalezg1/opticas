import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { useT } from '../../core/i18n/use-t';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { apiErrorMessage, firstName } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Screen } from '../../shared/components/screen/screen';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed, typography } from '../../shared/theme';

/** Igual que la espera del API entre dos códigos. */
const RESEND_SECONDS = 60;

/**
 * Confirma el correo con el código de 6 dígitos. Si ya puede entrar, abre la sesión; si se unió a
 * una óptica, avisa que falta la aprobación del administrador.
 */
export function VerifyEmailPage() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VerifyEmail'>>();
  const auth = useAuth();
  const toasts = useToasts();

  const [code, setCode] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const codeValid = /^\d{6}$/.test(code);

  const verify = () => {
    setTouched(true);
    if (!codeValid || loading) return;
    setLoading(true);
    setError('');
    api
      .verifyEmail(params.email, code, true)
      .then((response) => {
        if ('accessToken' in response) {
          // Con sesión la navegación cambia sola a las pantallas de la óptica.
          return auth
            .startSession(response, true)
            .then((user) => toasts.success(t('auth.verify.welcome', { name: firstName(user) })));
        }
        setLoading(false);
        setPending(true);
      })
      .catch((reason: unknown) => {
        setLoading(false);
        setError(apiErrorMessage(reason));
      });
  };

  const resend = () => {
    if (wait > 0) return;
    setWait(RESEND_SECONDS);
    api
      .resendVerification(params.email)
      .then(() => toasts.info(t('auth.verify.resent')))
      .catch((reason: unknown) => setError(apiErrorMessage(reason)));
  };

  if (pending) {
    return (
      <Screen>
        <SafeAreaView style={[styles.screen, styles.center]} edges={['bottom']}>
          <View style={styles.badge}>
            <Icon name="check-circle" size={28} color={colors.successText} />
          </View>
          <AppText variant="h2" style={styles.centerText} accessibilityRole="header">
            {t('auth.verify.confirmedTitle')}
          </AppText>
          <AppText style={[styles.lead, styles.centerText]}>
            {t('auth.verify.confirmedText')}
          </AppText>
          <Button
            style={styles.full}
            variant="dark"
            label={t('auth.verify.backToLogin')}
            onPress={() => navigation.popTo('Login', { email: params.email })}
          />
        </SafeAreaView>
      </Screen>
    );
  }

  return (
    <Screen>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <AppText variant="h1" accessibilityRole="header">
              {t('auth.verify.title')}
            </AppText>
            <AppText style={styles.lead}>
              {t('auth.verify.leadBefore')}{' '}
              <AppText weight="semibold" style={styles.strong}>
                {params.email}
              </AppText>
              .{params.pendingApproval ? ` ${t('auth.verify.leadApproval')}` : ''}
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
              autoFocus
              maxLength={6}
              returnKeyType="done"
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, ''))}
              onSubmitEditing={verify}
              error={touched && !codeValid && t('auth.fields.codeInvalid')}
            />

            <ErrorNote message={error} style={styles.error} />
            <Button
              variant="dark"
              label={loading ? t('auth.verify.submitting') : t('auth.verify.submit')}
              disabled={loading}
              onPress={verify}
            />
            <Button
              style={styles.secondary}
              variant="ghost"
              label={
                wait > 0 ? t('auth.verify.resendIn', { seconds: wait }) : t('auth.verify.resend')
              }
              disabled={wait > 0}
              onPress={resend}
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
    scroll: { flexGrow: 1, paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 24 },
    center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: gutter },
    centerText: { textAlign: 'center' },
    badge: {
      width: 56,
      height: 56,
      marginBottom: 20,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.lg,
      backgroundColor: colors.successSoft,
    },
    lead: { ...typography.body, marginTop: 8, marginBottom: 28, color: colors.muted },
    strong: { color: colors.text },
    field: { marginBottom: 16 },
    error: { marginBottom: 16 },
    secondary: { marginTop: 12 },
    full: { alignSelf: 'stretch' },
  })
);
