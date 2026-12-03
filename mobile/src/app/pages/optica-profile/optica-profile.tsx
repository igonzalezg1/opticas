import { useCallback, useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { environment } from '../../../environments/environment';
import { useT } from '../../core/i18n/use-t';
import { Branch, FiscalData, Optica } from '../../core/models/models';
import { api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { useToasts } from '../../core/services/toast';
import { INVOICING_ENABLED } from '../../core/utils/features';
import { apiErrorMessage } from '../../core/utils/format';
import { pickImage } from '../../core/utils/images';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

const EMPTY_FISCAL: FiscalData = {
  rfc: '',
  legalName: '',
  taxRegime: '',
  cfdiUse: 'G03',
  postalCode: '',
};

interface ProfileForm {
  name: string;
  description: string;
  phone: string;
  whatsapp: string;
  contactEmail: string;
  website: string;
  reservationHours: string;
  maxActiveReservations: string;
}

function formOf(optica: Optica): ProfileForm {
  return {
    name: optica.name,
    description: optica.description ?? '',
    phone: optica.phone ?? '',
    whatsapp: optica.whatsapp ?? '',
    contactEmail: optica.contactEmail ?? '',
    website: optica.website ?? '',
    reservationHours: String(optica.reservationHours),
    maxActiveReservations: String(optica.maxActiveReservations),
  };
}

/** El perfil público de la óptica, las reglas de sus apartados y sus datos fiscales. */
export function OpticaProfilePage() {
  const t = useT();
  const toasts = useToasts();

  const [optica, setOptica] = useState<Optica | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [fiscal, setFiscal] = useState<FiscalData>({ ...EMPTY_FISCAL });

  const apply = useCallback((next: Optica) => {
    setOptica(next);
    setForm(formOf(next));
    setFiscal({ ...EMPTY_FISCAL, ...(next.fiscal ?? {}) });
  }, []);

  useEffect(() => {
    Promise.all([api.optica(), api.branches()])
      .then(([loaded, loadedBranches]) => {
        setBranches(loadedBranches);
        apply(loaded);
      })
      .catch((reason: unknown) => setError(apiErrorMessage(reason)))
      .finally(() => setLoading(false));
  }, [apply]);

  const logoId = optica?.logoImageId;
  const logoUrl = logoId ? mediaUrl(`/api/media/${logoId}`) : null;
  // Sin estado y ciudad en alguna sucursal la gente no podría encontrarla.
  const canPublish = branches.some((branch) => branch.active && branch.state && branch.city);

  const patch = async (changes: Parameters<typeof api.updateOptica>[0]) => {
    setSaving(true);
    setError('');
    try {
      const updated = await api.updateOptica(changes);
      // Un cambio suelto (publicar, logo) no debe pisar lo que se está escribiendo en el formulario.
      if (optica && Object.keys(changes).length <= 1) setOptica(updated);
      else apply(updated);
      toasts.success(t('settings.optica.saved'));
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = () => {
    if (!optica || saving) return;
    patch({ published: !optica.published });
  };

  const pickLogo = async () => {
    setUploading(true);
    setError('');
    try {
      const data = await pickImage('library');
      if (!data) return;
      const image = await api.uploadImage(data);
      await patch({ logoImageId: image.id });
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setUploading(false);
    }
  };

  const save = () => {
    if (!form || saving) return;
    const fiscalValues = [fiscal.rfc, fiscal.legalName, fiscal.taxRegime, fiscal.postalCode].map(
      (value) => value.trim()
    );
    const filled = fiscalValues.filter(Boolean).length;
    if (filled !== 0 && filled !== fiscalValues.length) {
      setError(t('settings.optica.fiscalIncomplete'));
      return;
    }
    patch({
      name: form.name.trim(),
      description: form.description.trim() || null,
      phone: form.phone.trim() || null,
      whatsapp: form.whatsapp.trim() || null,
      contactEmail: form.contactEmail.trim() || null,
      website: form.website.trim() || null,
      reservationHours: Number(form.reservationHours),
      maxActiveReservations: Number(form.maxActiveReservations),
      fiscal: filled
        ? {
            rfc: fiscal.rfc.trim().toUpperCase(),
            legalName: fiscal.legalName.trim(),
            taxRegime: fiscal.taxRegime.trim(),
            cfdiUse: fiscal.cfdiUse || 'G03',
            postalCode: fiscal.postalCode.trim(),
          }
        : null,
    });
  };

  const field = (key: keyof ProfileForm) => ({
    value: form?.[key] ?? '',
    onChangeText: (value: string) => setForm((current) => current && { ...current, [key]: value }),
  });
  const fiscalField = (key: keyof FiscalData) => ({
    value: fiscal[key],
    onChangeText: (value: string) => setFiscal((current) => ({ ...current, [key]: value })),
  });

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('settings.optica.title')} subtitle={t('settings.optica.lead')} />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {loading ? (
              <Skeleton style={styles.skeleton} />
            ) : optica && form ? (
              <>
                <Card>
                  <View style={styles.publishRow}>
                    <View style={styles.iconBadge}>
                      <Icon name="building-storefront" size={20} color={colors.accentText} />
                    </View>
                    <View style={styles.flex}>
                      <AppText weight="semibold">{t('settings.optica.publish.title')}</AppText>
                      <AppText variant="small" style={styles.muted}>
                        {t(
                          optica.published
                            ? 'settings.optica.publish.on'
                            : 'settings.optica.publish.off'
                        )}
                      </AppText>
                      {!canPublish && !optica.published ? (
                        <AppText variant="small" style={styles.warning}>
                          {t('settings.optica.publish.needsBranch')}
                        </AppText>
                      ) : null}
                      {optica.published ? (
                        <AppText
                          variant="small"
                          weight="semibold"
                          style={styles.link}
                          accessibilityRole="link"
                          onPress={() =>
                            Linking.openURL(`${environment.webUrl}/opticas/${optica.slug}`).catch(
                              () => undefined
                            )
                          }
                        >
                          {t('settings.optica.publish.view')}
                        </AppText>
                      ) : null}
                    </View>
                    <Switch
                      value={optica.published}
                      disabled={saving || (!optica.published && !canPublish)}
                      onValueChange={togglePublished}
                      accessibilityLabel={t('settings.optica.publish.title')}
                      trackColor={{ false: colors.borderStrong, true: colors.success }}
                      thumbColor={colors.white}
                      ios_backgroundColor={colors.borderStrong}
                    />
                  </View>
                </Card>

                <Card style={styles.section}>
                  <AppText variant="h3">{t('settings.optica.profile')}</AppText>
                  <View style={styles.logoRow}>
                    <View style={styles.logoBox}>
                      {logoUrl ? (
                        <Image source={{ uri: logoUrl }} style={styles.logo} resizeMode="contain" />
                      ) : (
                        <Icon name="photo" size={28} color={colors.subtle} />
                      )}
                    </View>
                    <View style={styles.logoActions}>
                      <Button
                        size="sm"
                        variant="secondary"
                        label={t(
                          logoUrl ? 'settings.optica.logoChange' : 'settings.optica.logoUpload'
                        )}
                        disabled={uploading}
                        onPress={pickLogo}
                      />
                      {logoUrl ? (
                        <Pressable
                          accessibilityRole="button"
                          hitSlop={8}
                          onPress={() => patch({ logoImageId: null })}
                        >
                          <AppText weight="semibold" style={styles.link}>
                            {t('settings.optica.logoRemove')}
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                  <TextField
                    label={t('settings.optica.name')}
                    maxLength={120}
                    autoCapitalize="words"
                    {...field('name')}
                  />
                  <View>
                    <TextField
                      label={t('settings.optica.description')}
                      multiline
                      maxLength={1000}
                      {...field('description')}
                    />
                    <AppText variant="small" style={styles.hint}>
                      {t('settings.optica.descriptionHint')}
                    </AppText>
                  </View>
                </Card>

                <Card style={styles.section}>
                  <AppText variant="h3">{t('settings.optica.contact')}</AppText>
                  <TextField
                    label={t('settings.optica.phone')}
                    keyboardType="phone-pad"
                    maxLength={20}
                    {...field('phone')}
                  />
                  <View>
                    <TextField
                      label={t('settings.optica.whatsapp')}
                      keyboardType="phone-pad"
                      maxLength={20}
                      {...field('whatsapp')}
                    />
                    <AppText variant="small" style={styles.hint}>
                      {t('settings.optica.whatsappHint')}
                    </AppText>
                  </View>
                  <TextField
                    label={t('settings.optica.contactEmail')}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={120}
                    {...field('contactEmail')}
                  />
                  <TextField
                    label={t('settings.optica.website')}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={160}
                    {...field('website')}
                  />
                </Card>

                <Card style={styles.section}>
                  <AppText variant="h3">{t('settings.optica.reservations')}</AppText>
                  <View>
                    <TextField
                      label={t('settings.optica.reservationHours')}
                      keyboardType="number-pad"
                      maxLength={3}
                      {...field('reservationHours')}
                    />
                    <AppText variant="small" style={styles.hint}>
                      {t('settings.optica.reservationHoursHint')}
                    </AppText>
                  </View>
                  <View>
                    <TextField
                      label={t('settings.optica.maxActive')}
                      keyboardType="number-pad"
                      maxLength={2}
                      {...field('maxActiveReservations')}
                    />
                    <AppText variant="small" style={styles.hint}>
                      {t('settings.optica.maxActiveHint')}
                    </AppText>
                  </View>
                </Card>

                {INVOICING_ENABLED ? (
                  <Card style={styles.section}>
                    <View>
                      <AppText variant="h3">{t('settings.optica.fiscal')}</AppText>
                      <AppText variant="small" style={styles.muted}>
                        {t('settings.optica.fiscalLead')}
                      </AppText>
                    </View>
                    <TextField
                      label={t('settings.optica.rfc')}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={13}
                      {...fiscalField('rfc')}
                    />
                    <TextField
                      label={t('settings.optica.legalName')}
                      maxLength={200}
                      {...fiscalField('legalName')}
                    />
                    <TextField
                      label={t('settings.optica.taxRegime')}
                      keyboardType="number-pad"
                      maxLength={3}
                      placeholder="612"
                      {...fiscalField('taxRegime')}
                    />
                    <TextField
                      label={t('settings.optica.fiscalPostalCode')}
                      keyboardType="number-pad"
                      maxLength={5}
                      {...fiscalField('postalCode')}
                    />
                  </Card>
                ) : null}

                <ErrorNote message={error} />
                <Button
                  variant="dark"
                  label={t('settings.optica.save')}
                  disabled={saving || form.name.trim().length < 2}
                  onPress={save}
                />
              </>
            ) : (
              <ErrorNote message={error} />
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
    flex: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40, gap: 14 },
    skeleton: { height: 160, borderRadius: radius.lg },
    muted: { marginTop: 2, color: colors.muted },
    warning: { marginTop: 8, color: colors.warningText },
    link: { marginTop: 8, color: colors.accentText },
    hint: { marginTop: 6, color: colors.muted },
    section: { gap: 16 },
    publishRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    iconBadge: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
    },
    logoRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    logoBox: {
      width: 80,
      height: 80,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    logo: { width: '100%', height: '100%' },
    logoActions: { flex: 1, alignItems: 'flex-start', gap: 4 },
  })
);
