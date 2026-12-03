import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { JoinInfo, MexicoState, RegisterMode } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useT } from '../../core/i18n/use-t';
import { RootStackParamList } from '../../core/services/navigation';
import { apiErrorMessage, openLegalPage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Art } from '../../shared/components/art/art';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Screen } from '../../shared/components/screen/screen';
import { Segmented } from '../../shared/components/segmented/segmented';
import { Select } from '../../shared/components/select/select';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, themed, typography } from '../../shared/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Registro propio: abre una óptica nueva (queda como dueño) o se une a una óptica con el código
 * que le pasa su dueño.
 */
export function RegisterPage() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const [mode, setMode] = useState<RegisterMode>('create_optica');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [opticaName, setOpticaName] = useState('');
  const [opticaCode, setOpticaCode] = useState('');
  const [state, setState] = useState('');
  const [city, setCity] = useState('');
  const [states, setStates] = useState<MexicoState[]>([]);
  const [joinInfo, setJoinInfo] = useState<JoinInfo | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .states()
      .then(setStates)
      .catch(() => undefined);
  }, []);

  const joinCodeReady = mode === 'join_optica' && opticaCode.replace(/[^0-9a-z]/gi, '').length >= 8;

  useEffect(() => {
    setJoinInfo(null);
    setBranchId(null);
    if (!joinCodeReady) return;
    let cancelled = false;
    api
      .joinInfo(opticaCode.trim())
      .then((info) => {
        if (cancelled) return;
        setJoinInfo(info);
        if (info.branches.length === 1) setBranchId(info.branches[0].id);
        setError('');
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(apiErrorMessage(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [joinCodeReady, opticaCode]);

  const modes = [
    { value: 'create_optica', label: t('auth.register.modeCreate') },
    { value: 'join_optica', label: t('auth.register.modeJoin') },
  ] as const;

  const joining = mode === 'join_optica';
  const cleanEmail = email.trim().toLowerCase();
  const valid = {
    name: name.trim().length >= 2,
    email: EMAIL.test(cleanEmail),
    password: password.length >= 8 && password.length <= 72,
    optica: joining
      ? opticaCode.replace(/[^0-9a-z]/gi, '').length >= 4
      : opticaName.trim().length >= 2,
    branch: !joining || branchId !== null,
    // Con estado y ciudad la gente puede encontrar la óptica en el portal desde el primer día.
    place: joining || (!!state && city.trim().length >= 2),
  };

  const submit = () => {
    setTouched(true);
    if (!Object.values(valid).every(Boolean) || !accepted || loading) return;
    setLoading(true);
    setError('');
    api
      .register({
        mode,
        name: name.trim(),
        email: cleanEmail,
        password,
        acceptTerms: true,
        ...(joining
          ? { opticaCode: opticaCode.trim(), branchId: branchId as number }
          : { opticaName: opticaName.trim(), state, city: city.trim() }),
      })
      .then((response) => {
        setLoading(false);
        navigation.navigate('VerifyEmail', {
          email: response.email,
          pendingApproval: response.pendingApproval,
        });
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
            <View style={styles.head}>
              <View style={styles.headText}>
                <AppText variant="h1" accessibilityRole="header">
                  {t('auth.register.title')}
                </AppText>
                <AppText style={styles.lead}>
                  {joining ? t('auth.register.leadJoin') : t('auth.register.leadCreate')}
                </AppText>
              </View>
              <Art name="optica" width={96} />
            </View>

            <Segmented
              style={styles.segmented}
              options={modes}
              value={mode}
              onChange={(value) => {
                setMode(value);
                setError('');
              }}
              accessibilityLabel={t('auth.register.modeLabel')}
            />

            <TextField
              containerStyle={styles.field}
              label={t('auth.register.name')}
              required
              icon="user"
              placeholder={t('auth.register.namePlaceholder')}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              value={name}
              onChangeText={setName}
              error={touched && !valid.name && t('auth.register.nameInvalid')}
            />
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
              value={email}
              onChangeText={setEmail}
              error={touched && !valid.email && t('auth.fields.emailInvalid')}
            />
            <TextField
              containerStyle={styles.field}
              label={t('auth.fields.password')}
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
              error={touched && !valid.password && t('auth.fields.passwordInvalid')}
            />
            {joining ? (
              <TextField
                containerStyle={styles.field}
                label={t('auth.register.opticaCode')}
                required
                icon="building-office-2"
                placeholder="ABCD-2345"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
                value={opticaCode}
                onChangeText={(value) => setOpticaCode(value.toUpperCase())}
                error={touched && !valid.optica && t('auth.register.opticaCodeInvalid')}
              />
            ) : (
              <TextField
                containerStyle={styles.field}
                label={t('auth.register.opticaName')}
                required
                icon="building-office-2"
                placeholder={t('auth.register.opticaNamePlaceholder')}
                autoCapitalize="words"
                autoComplete="organization"
                textContentType="organizationName"
                value={opticaName}
                onChangeText={setOpticaName}
                error={touched && !valid.optica && t('auth.register.opticaNameInvalid')}
              />
            )}
            {joinInfo ? (
              <View style={styles.field}>
                <AppText variant="small" style={styles.found}>
                  {t('auth.register.joinFound', { optica: joinInfo.optica.name })}
                </AppText>
                <Select
                  label={t('auth.register.branch')}
                  required
                  placeholder={t('auth.register.branchChoose')}
                  value={branchId}
                  options={joinInfo.branches.map((item) => ({
                    value: item.id,
                    label: item.city ? `${item.name} · ${item.city}` : item.name,
                  }))}
                  onChange={setBranchId}
                  error={touched && !valid.branch && t('auth.register.branchInvalid')}
                />
              </View>
            ) : null}
            {joining ? null : (
              <View style={styles.field}>
                <Select
                  label={t('auth.register.state')}
                  required
                  placeholder={t('auth.register.stateChoose')}
                  value={state || null}
                  options={states.map((item) => ({ value: item.code, label: item.name }))}
                  onChange={setState}
                  error={touched && !valid.place && t('auth.register.placeInvalid')}
                />
                <TextField
                  containerStyle={styles.city}
                  label={t('auth.register.city')}
                  required
                  icon="map-pin"
                  autoCapitalize="words"
                  autoComplete="address-line2"
                  maxLength={120}
                  value={city}
                  onChangeText={setCity}
                  invalid={touched && !valid.place}
                />
              </View>
            )}

            <Pressable
              style={styles.terms}
              hitSlop={6}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: accepted }}
              onPress={() => setAccepted((value) => !value)}
            >
              <View
                style={[
                  styles.check,
                  accepted && styles.checkOn,
                  touched && !accepted && styles.checkError,
                ]}
              >
                {accepted ? <Icon name="check" size={14} color={colors.onBrand} /> : null}
              </View>
              <AppText style={styles.termsText}>
                {t('auth.register.acceptBefore')}{' '}
                <AppText
                  weight="semibold"
                  style={styles.link}
                  accessibilityRole="link"
                  onPress={() => openLegalPage('terms')}
                >
                  {t('auth.register.acceptTerms')}
                </AppText>{' '}
                {t('auth.register.acceptBetween')}{' '}
                <AppText
                  weight="semibold"
                  style={styles.link}
                  accessibilityRole="link"
                  onPress={() => openLegalPage('privacy')}
                >
                  {t('auth.register.acceptPrivacy')}
                </AppText>
                .
              </AppText>
            </Pressable>

            <ErrorNote message={error} style={styles.error} />
            <Button
              variant="dark"
              label={loading ? t('auth.register.submitting') : t('auth.register.submit')}
              trailingIcon={loading ? undefined : 'arrow-right'}
              disabled={loading}
              onPress={submit}
            />

            <AppText style={styles.footer}>
              {t('auth.register.haveAccount')}{' '}
              <AppText
                weight="semibold"
                style={styles.link}
                accessibilityRole="link"
                onPress={() => navigation.popTo('Login')}
              >
                {t('auth.register.login')}
              </AppText>
            </AppText>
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
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 20 },
    headText: { flex: 1 },
    lead: { ...typography.body, marginTop: 8, color: colors.muted },
    segmented: { marginBottom: 24 },
    field: { marginBottom: 16 },
    city: { marginTop: 16 },
    found: { marginBottom: 12, color: colors.muted },
    terms: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginTop: 4,
      marginBottom: 24,
    },
    check: {
      width: 22,
      height: 22,
      marginTop: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    checkOn: { borderColor: colors.brand, backgroundColor: colors.brand },
    checkError: { borderColor: colors.danger },
    termsText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.muted },
    link: { fontSize: 14, color: colors.accentText },
    error: { marginBottom: 16 },
    footer: { marginTop: 24, fontSize: 14, textAlign: 'center', color: colors.muted },
  })
);
