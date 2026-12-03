import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { environment } from '../../../environments/environment';
import { useAuth } from '../../core/services/auth';
import { useT } from '../../core/i18n/use-t';
import { RootStackParamList } from '../../core/services/navigation';
import { session } from '../../core/services/session';
import { useToasts } from '../../core/services/toast';
import { apiErrorBody, apiErrorCode, apiErrorMessage, firstName } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Art } from '../../shared/components/art/art';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';
import { Icon } from '../../shared/components/icon/icon';
import { Logo } from '../../shared/components/logo/logo';
import { Screen } from '../../shared/components/screen/screen';
import { TextField } from '../../shared/components/text-field/text-field';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';
import { colors, gutter, themed, typography } from '../../shared/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Primera pantalla de la app: sin sesión no hay nada más. */
export function LoginPage() {
  const t = useT();
  const auth = useAuth();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Login'>>();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [wrongPortal, setWrongPortal] = useState<'portal' | 'admin' | null>(null);

  // Si la última vez marcó "Recuérdame", su correo ya viene escrito.
  useEffect(() => {
    session
      .lastEmail()
      .then((saved) => {
        if (saved) setEmail((current) => current || saved);
      })
      .catch(() => undefined);
  }, []);

  // Al volver de poner una contraseña nueva, su correo ya viene escrito.
  const returnedEmail = route.params?.email;
  useEffect(() => {
    if (!returnedEmail) return;
    setEmail(returnedEmail);
    setPassword('');
    setError('');
    setTouched(false);
    passwordRef.current?.focus();
  }, [returnedEmail]);

  const emailValid = EMAIL.test(email.trim());

  const submit = () => {
    setTouched(true);
    if (!emailValid || !password || loading) return;

    setLoading(true);
    setError('');
    setWrongPortal(null);
    auth
      // Al haber sesión la navegación cambia sola a las pantallas de la óptica.
      .login(email.trim().toLowerCase(), password, remember)
      .then((user) => toasts.success(t('auth.login.welcomeBack', { name: firstName(user) })))
      .catch((reason: unknown) => {
        setLoading(false);
        // Contraseña correcta pero falta confirmar el correo: el API ya mandó un código.
        if (apiErrorCode(reason) === 'EMAIL_NOT_VERIFIED') {
          navigation.navigate('VerifyEmail', { email: email.trim().toLowerCase() });
          return;
        }
        if (apiErrorCode(reason) === 'WRONG_PORTAL') {
          const portal = apiErrorBody<{ portal?: string }>(reason)?.portal;
          setWrongPortal(portal === 'admin' ? 'admin' : 'portal');
        }
        setError(apiErrorMessage(reason));
      });
  };

  return (
    <Screen>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View>
              <View style={styles.brandRow}>
                <View style={styles.brand}>
                  <Logo />
                  <AppText variant="small" style={styles.tagline}>
                    {t('auth.login.kicker')}
                  </AppText>
                </View>
                <ThemeToggle />
              </View>

              <View style={styles.titleRow}>
                <AppText variant="display" style={styles.title} accessibilityRole="header">
                  {`${t('auth.login.titleLine1')}\n${t('auth.login.titleLine2')}`}
                </AppText>
                <Art name="mascota-3d" width={108} />
              </View>
              <AppText style={styles.lead}>{t('auth.login.lead')}</AppText>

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
                returnKeyType="next"
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={() => passwordRef.current?.focus()}
                submitBehavior="submit"
                error={touched && !emailValid && t('auth.fields.emailInvalid')}
              />
              <TextField
                ref={passwordRef}
                containerStyle={styles.field}
                label={t('auth.fields.password')}
                required
                icon="lock-closed"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={submit}
                error={touched && !password && t('auth.login.passwordRequired')}
                trailing={
                  <Pressable
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? t('auth.login.hidePassword') : t('auth.login.showPassword')
                    }
                    onPress={() => setShowPassword((value) => !value)}
                  >
                    <Icon
                      name={showPassword ? 'eye-slash' : 'eye'}
                      size={20}
                      color={colors.subtle}
                    />
                  </Pressable>
                }
              />

              <View style={styles.options}>
                <Pressable
                  style={styles.remember}
                  hitSlop={8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: remember }}
                  onPress={() => setRemember((value) => !value)}
                >
                  <View style={[styles.check, remember && styles.checkOn]}>
                    {remember ? <Icon name="check" size={14} color={colors.onBrand} /> : null}
                  </View>
                  <AppText weight="medium">{t('auth.login.remember')}</AppText>
                </Pressable>
                <AppText
                  weight="semibold"
                  style={styles.link}
                  accessibilityRole="link"
                  onPress={() =>
                    navigation.navigate('ForgotPassword', {
                      email: emailValid ? email.trim().toLowerCase() : undefined,
                    })
                  }
                >
                  {t('auth.login.forgot')}
                </AppText>
              </View>

              <ErrorNote message={error} style={styles.error} />
              {wrongPortal ? (
                <View style={styles.error}>
                  <AppText style={styles.wrongPortal}>{t('reservations.wrongPortalApp')}</AppText>
                  <AppText
                    weight="semibold"
                    style={styles.link}
                    accessibilityRole="link"
                    onPress={() =>
                      Linking.openURL(
                        `${environment.webUrl}${
                          wrongPortal === 'admin' ? '/admin/login' : '/cuenta/entrar'
                        }`
                      ).catch(() => undefined)
                    }
                  >
                    {t(`admin.login.wrongPortal.${wrongPortal}`)}
                  </AppText>
                </View>
              ) : null}
              <Button
                variant="dark"
                label={loading ? t('auth.login.submitting') : t('auth.login.submit')}
                trailingIcon={loading ? undefined : 'arrow-right'}
                disabled={loading}
                onPress={submit}
              />
            </View>

            <View>
              <AppText style={styles.footer}>
                {t('auth.login.noAccount')}{' '}
                <AppText
                  weight="semibold"
                  style={styles.footerStrong}
                  accessibilityRole="link"
                  onPress={() => navigation.navigate('Register')}
                >
                  {t('auth.login.createAccount')}
                </AppText>
              </AppText>
              <ZelunkoSeal color={colors.muted} style={styles.seal} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: {
      flexGrow: 1,
      justifyContent: 'space-between',
      paddingHorizontal: gutter,
      paddingTop: 24,
      paddingBottom: 16,
    },
    brandRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
    brand: { gap: 6 },
    tagline: { color: colors.muted },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: 12,
      marginTop: 28,
    },
    title: { flexShrink: 1 },
    lead: { ...typography.body, marginTop: 8, marginBottom: 28, color: colors.muted },
    field: { marginBottom: 16 },
    options: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      marginBottom: 24,
    },
    remember: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    check: {
      width: 22,
      height: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    checkOn: { borderColor: colors.brand, backgroundColor: colors.brand },
    link: { flexShrink: 1, fontSize: 14, textAlign: 'right', color: colors.accentText },
    error: { marginBottom: 16 },
    wrongPortal: { marginBottom: 8, fontSize: 14, lineHeight: 20, color: colors.muted },
    footer: {
      marginTop: 32,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center',
      color: colors.muted,
    },
    footerStrong: { fontSize: 14, color: colors.accentText },
    seal: { marginTop: 24, alignSelf: 'center' },
  })
);
