import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { environment } from '../../../environments/environment';
import { useT } from '../../core/i18n/use-t';
import { Optica } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { API_URL } from '../../core/utils/api-url';
import { apiErrorMessage, openLegalPage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Avatar } from '../../shared/components/avatar/avatar';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { DeleteAccount } from '../../shared/components/delete-account/delete-account';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { TextField } from '../../shared/components/text-field/text-field';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';
import { blockGap, colors, gutter, radius, themed } from '../../shared/theme';

/** La cuenta, la óptica (y su código para invitar) y cerrar sesión. */
export function AccountPage() {
  const t = useT();
  const auth = useAuth();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const user = auth.user!;
  const isOwner = user.role === 'owner';

  const [optica, setOptica] = useState<Optica | null>(null);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  // Solo el dueño ve el código de su óptica.
  useEffect(() => {
    if (!isOwner) return;
    api
      .optica()
      .then(setOptica)
      .catch(() => undefined);
  }, [isOwner]);

  // El ZIP lo baja el navegador del teléfono con un boleto de corta vida.
  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { ticket } = await api.requestExport();
      await Linking.openURL(`${API_URL}/export/download?ticket=${encodeURIComponent(ticket)}`);
      toasts.success(t('account.export.started'));
    } catch (reason) {
      toasts.error(apiErrorMessage(reason));
    } finally {
      setExporting(false);
    }
  };

  const nameInvalid = name.trim().length < 2;
  const changed = name.trim() !== user.name || phone.trim() !== (user.phone ?? '');

  const save = () => {
    if (nameInvalid || !changed || saving) return;
    setSaving(true);
    setError('');
    api
      .updateProfile({ name: name.trim(), phone: phone.trim() || null })
      .then((updated) => {
        auth.setUser(updated);
        setName(updated.name);
        setPhone(updated.phone ?? '');
        toasts.success(t('account.toast.saved'));
      })
      .catch((reason: unknown) => setError(apiErrorMessage(reason)))
      .finally(() => setSaving(false));
  };

  const shareCode = (info: Optica) =>
    Share.share({
      message: t('account.joinCode.shareMessage', {
        optica: info.name,
        url: `${environment.webUrl}/panel/register`,
        code: info.joinCode,
      }),
    }).catch(() => undefined);

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('account.title')} />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Card style={styles.profile}>
            <Avatar name={user.name} size={52} />
            <View style={styles.flex}>
              <AppText variant="h3" numberOfLines={1}>
                {user.name}
              </AppText>
              <AppText variant="small" style={styles.muted} numberOfLines={1}>
                {t(`nav.panel.roles.${user.role}`)}
                {user.optica ? ` · ${user.optica.name}` : ''}
              </AppText>
            </View>
          </Card>

          {isOwner ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Billing')}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Card style={[styles.card, styles.billingRow]}>
                <View style={styles.iconBadge}>
                  <Icon name="credit-card" size={20} color={colors.accentText} />
                </View>
                <View style={styles.flex}>
                  <AppText weight="semibold">{t('account.billingLink.title')}</AppText>
                  <AppText variant="small" style={styles.muted}>
                    {t('account.billingLink.admin')}
                  </AppText>
                </View>
                <Icon name="chevron-right" size={18} color={colors.subtle} />
              </Card>
            </Pressable>
          ) : null}

          <Card style={[styles.card, styles.billingRow]}>
            <AppText weight="semibold" style={styles.flex}>
              {t('common.darkMode')}
            </AppText>
            <ThemeToggle />
          </Card>

          {optica ? (
            <Card style={styles.card}>
              <View style={styles.row}>
                <View style={styles.iconBadge}>
                  <Icon name="building-office-2" size={20} color={colors.accentText} />
                </View>
                <View style={styles.flex}>
                  <AppText weight="semibold">{t('account.joinCode.title')}</AppText>
                  <AppText variant="small" style={styles.muted}>
                    {t('account.joinCode.hint')}
                  </AppText>
                </View>
              </View>
              <View style={styles.code}>
                <AppText
                  variant="h2"
                  style={styles.codeText}
                  selectable
                  accessibilityLabel={t('account.joinCode.ariaLabel', {
                    code: optica.joinCode.split('').join(' '),
                  })}
                >
                  {optica.joinCode}
                </AppText>
              </View>
              <Button
                variant="secondary"
                icon="share"
                label={t('account.joinCode.share')}
                onPress={() => shareCode(optica)}
              />
            </Card>
          ) : null}

          <AppText variant="overline" style={styles.section}>
            {t('account.form.title')}
          </AppText>
          <Card>
            <TextField
              containerStyle={styles.field}
              label={t('account.form.name')}
              icon="user"
              autoComplete="name"
              value={name}
              onChangeText={setName}
              error={nameInvalid && t('account.form.nameInvalid')}
            />
            <TextField
              containerStyle={styles.field}
              label={t('account.form.email')}
              icon="envelope"
              value={user.email}
              editable={false}
              style={styles.readOnly}
            />
            <TextField
              containerStyle={styles.field}
              label={t('account.form.phone')}
              hint={t('account.form.optional')}
              icon="phone"
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              value={phone}
              onChangeText={setPhone}
            />
            <ErrorNote message={error} style={styles.error} />
            <Button
              variant="dark"
              label={saving ? t('account.form.saving') : t('account.form.save')}
              disabled={!changed || nameInvalid || saving}
              onPress={save}
            />
          </Card>

          <View style={styles.links}>
            <AppText
              style={styles.link}
              accessibilityRole="link"
              onPress={() => openLegalPage('terms')}
            >
              {t('account.terms')}
            </AppText>
            <AppText
              style={styles.link}
              accessibilityRole="link"
              onPress={() => openLegalPage('privacy')}
            >
              {t('account.privacy')}
            </AppText>
            <AppText
              style={styles.link}
              accessibilityRole="link"
              onPress={() => openLegalPage('patient-notice')}
            >
              {t('account.patientNotice')}
            </AppText>
          </View>

          {isOwner ? (
            <Card style={styles.card}>
              <AppText weight="semibold">{t('account.export.title')}</AppText>
              <AppText variant="small" style={styles.muted}>
                {t('account.export.hint')}
              </AppText>
              <Button
                style={styles.exportButton}
                variant="secondary"
                icon="arrow-down-tray"
                label={exporting ? t('account.export.preparing') : t('account.export.download')}
                disabled={exporting}
                onPress={exportData}
              />
            </Card>
          ) : null}

          <Button
            style={styles.logout}
            variant="secondary"
            icon="arrow-right-start-on-rectangle"
            label={t('account.logout')}
            onPress={() => {
              auth.logout();
              toasts.info(t('account.toast.loggedOut'));
            }}
          />
          <DeleteAccount
            style={styles.card}
            warning={t(isOwner ? 'account.delete.ownerWarning' : 'account.delete.staffWarning')}
            request={api.deleteAccount}
            onDeleted={() => {
              auth.logout();
              toasts.info(t('account.delete.done'));
            }}
          />
          <ZelunkoSeal color={colors.muted} style={styles.seal} />
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    exportButton: { marginTop: 12 },
    screen: { flex: 1 },
    flex: { flex: 1 },
    scroll: { flexGrow: 1, paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 32 },
    muted: { marginTop: 2, color: colors.muted },
    profile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    card: { marginTop: 12 },
    billingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    pressed: { opacity: 0.7 },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    iconBadge: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
    },
    code: {
      alignItems: 'center',
      marginVertical: 16,
      paddingVertical: 14,
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    codeText: { letterSpacing: 3, fontVariant: ['tabular-nums'] },
    section: { marginTop: blockGap, marginBottom: 10, color: colors.muted },
    field: { marginBottom: 16 },
    readOnly: { backgroundColor: colors.surface, color: colors.muted },
    error: { marginBottom: 16 },
    links: { marginTop: blockGap, gap: 14 },
    link: { color: colors.accentText },
    logout: { marginTop: blockGap },
    seal: { marginTop: 32, alignSelf: 'center' },
  })
);
