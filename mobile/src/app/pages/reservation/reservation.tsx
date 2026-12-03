import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { StaffReservationDetail } from '../../core/models/portal';
import { api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { useAuth } from '../../core/services/auth';
import { RootStackParamList } from '../../core/services/navigation';
import { portalApi } from '../../core/services/portal-api';
import { useToasts } from '../../core/services/toast';
import { sessionWhen } from '../../core/utils/dates';
import { apiErrorCode, apiErrorMessage, apiErrorStatus } from '../../core/utils/format';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { isActiveReservation } from '../../core/utils/portal';
import { localDay } from '../../core/utils/reservation-chat';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { useScreenActive } from '../../shared/components/reservation-chat/use-screen-active';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import type { CatalogParamList } from '../catalog.routes';
import { reservationLeft } from '../reservations/reservation-left';
import { ReservationStatusBadge } from '../reservations/reservation-status-badge';

type Dialog = 'reject' | 'extend' | null;

const PRESETS = [24, 48, 72];
const DEFAULT_HOURS = '48';
const DEFAULT_TIMEZONE = 'America/Mexico_City';

/** Un apartado: confirmar, rechazar con motivo, alargar el plazo, escribir por WhatsApp o venderlo. */
export function ReservationPage() {
  const t = useT();
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const id = useRoute<RouteProp<CatalogParamList, 'Reservation'>>().params.id;
  const canWrite = ['owner', 'seller'].includes(user?.role ?? '');
  const active = useScreenActive();
  const loadedOnce = useRef(false);

  const [reservation, setReservation] = useState<StaffReservationDetail | null>(null);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogError, setDialogError] = useState('');
  const [reason, setReason] = useState('');
  const [hours, setHours] = useState(DEFAULT_HOURS);
  const [submitted, setSubmitted] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setError('');
    try {
      const [loaded, branches] = await Promise.all([
        portalApi.reservation(id),
        api.branches().catch(() => []),
      ]);
      setReservation(loaded);
      loadedOnce.current = true;
      setTimezone(
        branches.find((branch) => branch.id === loaded.branch.id)?.timezone ?? DEFAULT_TIMEZONE
      );
    } catch (failure) {
      setReservation(null);
      if (apiErrorStatus(failure) === 404) setNotFound(true);
      else setError(apiErrorMessage(failure));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!active || !loadedOnce.current) return;
    portalApi
      .reservation(id)
      .then(setReservation)
      .catch(() => undefined);
  }, [active, id]);

  const open = !!reservation && isActiveReservation(reservation.status);
  const left = reservation
    ? reservationLeft(reservation.status, reservation.expiresAt, Date.now())
    : '';
  const when = (iso: string) => sessionWhen(iso, timezone);
  const reasonOk = reason.trim().length >= 3 && reason.trim().length <= 200;
  const hoursValue = (() => {
    const value = Number(hours);
    return Number.isInteger(value) && value >= 1 && value <= 720 ? value : null;
  })();

  const openDialog = (next: Dialog) => {
    setDialogError('');
    setSubmitted(false);
    setReason('');
    setHours(DEFAULT_HOURS);
    setDialog(next);
  };

  const act = async (action: () => Promise<unknown>, doneKey: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setDialogError('');
    try {
      await action();
      setDialog(null);
      toasts.success(t(doneKey));
      setReservation(await portalApi.reservation(id));
    } catch (failure) {
      const closed = apiErrorCode(failure) === 'RESERVATION_CLOSED';
      const message = closed ? t('reservations.closedError') : apiErrorMessage(failure);
      if (dialog) setDialogError(message);
      else setError(message);
      if (closed) {
        setDialog(null);
        load();
      }
    } finally {
      setBusy(false);
    }
  };

  const reject = () => {
    setSubmitted(true);
    if (!reasonOk) return;
    act(() => portalApi.rejectReservation(id, reason.trim()), 'reservations.rejected');
  };

  const extend = () => {
    setSubmitted(true);
    if (hoursValue === null) return;
    act(() => portalApi.extendReservation(id, hoursValue), 'reservations.extended');
  };

  const openNewSale = () =>
    (navigation.navigate as (name: string, params: { reservationId: number }) => void)('NewSale', {
      reservationId: id,
    });

  const openChat = () => navigation.navigate('ReservationChat', { id });
  const openUrl = (url: string) => Linking.openURL(url).catch(() => undefined);
  const cover = mediaUrl(reservation?.product.images[0]?.url);

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={reservation?.code ?? t('reservations.detail.folio')} />
        <ScrollView contentContainerStyle={styles.scroll}>
          {loading ? (
            <Skeleton style={styles.skeleton} />
          ) : notFound ? (
            <Card style={styles.section}>
              <AppText variant="h3">{t('reservations.detail.notFound')}</AppText>
              <AppText style={styles.muted}>{t('reservations.detail.notFoundText')}</AppText>
            </Card>
          ) : reservation ? (
            <>
              <View style={styles.status}>
                <ReservationStatusBadge status={reservation.status} />
                {left ? (
                  <AppText variant="small" style={styles.muted}>
                    {left}
                  </AppText>
                ) : null}
              </View>
              <ErrorNote message={error} />

              <View style={styles.actions}>
                <Button
                  icon="chat-bubble-left-right"
                  label={`${t('reservations.chat.title', { name: reservation.customer.name })}${
                    reservation.unreadMessages > 0 ? ` (${reservation.unreadMessages})` : ''
                  }`}
                  accessibilityLabel={[
                    t('reservations.chat.title', { name: reservation.customer.name }),
                    reservation.unreadMessages > 0
                      ? tCount('reservations.unread', reservation.unreadMessages)
                      : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  onPress={openChat}
                />
                {canWrite && open ? (
                  <>
                    {reservation.status === 'pending' ? (
                      <Button
                        label={t('reservations.confirm')}
                        disabled={busy}
                        onPress={() =>
                          act(() => portalApi.confirmReservation(id), 'reservations.confirmed')
                        }
                      />
                    ) : null}
                    <Button
                      variant={reservation.status === 'confirmed' ? 'primary' : 'dark'}
                      icon="shopping-bag"
                      label={t('reservations.detail.convert')}
                      onPress={() => openNewSale()}
                    />
                    <Button
                      variant="secondary"
                      icon="chat-bubble-left-right"
                      label={t('reservations.detail.whatsapp')}
                      onPress={() => openUrl(reservation.whatsappLink)}
                    />
                    <View style={styles.pair}>
                      <Button
                        style={styles.half}
                        variant="secondary"
                        label={t('reservations.detail.extend')}
                        onPress={() => openDialog('extend')}
                      />
                      <Button
                        style={styles.half}
                        variant="danger"
                        label={t('reservations.detail.reject')}
                        onPress={() => openDialog('reject')}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      icon="chat-bubble-left-right"
                      label={t('reservations.detail.whatsapp')}
                      onPress={() => openUrl(reservation.whatsappLink)}
                    />
                    {reservation.saleId ? (
                      <Button
                        variant="secondary"
                        label={t('reservations.detail.viewSale')}
                        onPress={() =>
                          navigation.navigate('Sale', { id: reservation.saleId as number })
                        }
                      />
                    ) : null}
                    <AppText variant="small" style={styles.muted}>
                      {t(open ? 'reservations.detail.readOnly' : 'reservations.detail.closedNote')}
                    </AppText>
                  </>
                )}
              </View>

              <Card style={styles.section}>
                <AppText variant="overline" style={styles.muted}>
                  {t('reservations.detail.product')}
                </AppText>
                <View style={styles.product}>
                  <View style={styles.photo}>
                    {cover ? (
                      <Image
                        source={{ uri: cover }}
                        style={styles.image}
                        accessibilityLabel={reservation.product.name}
                      />
                    ) : (
                      <Icon name="photo" size={28} color={colors.subtle} />
                    )}
                  </View>
                  <View style={styles.productInfo}>
                    <AppText
                      variant="h3"
                      numberOfLines={2}
                      accessibilityRole="button"
                      onPress={() => navigation.navigate('Product', { id: reservation.product.id })}
                    >
                      {reservation.product.name}
                    </AppText>
                    <AppText variant="small" style={styles.muted}>
                      {[
                        [reservation.product.brand, reservation.product.model]
                          .filter(Boolean)
                          .join(' '),
                        reservation.product.sku
                          ? t('reservations.detail.sku', { sku: reservation.product.sku })
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                    <AppText weight="bold" style={styles.tabular}>
                      {pesos(reservation.price)}
                      <AppText variant="small" style={styles.muted}>
                        {' · '}
                        {t('reservations.detail.quantity')} {reservation.quantity}
                      </AppText>
                    </AppText>
                  </View>
                </View>
              </Card>

              <Card style={styles.section}>
                <AppText variant="overline" style={styles.muted}>
                  {t('reservations.detail.customer')}
                </AppText>
                <AppText variant="h3">{reservation.customer.name}</AppText>
                <Field label={t('reservations.detail.phone')}>
                  <AppText
                    weight="semibold"
                    accessibilityRole="link"
                    onPress={() => openUrl(`tel:${reservation.customer.phone}`)}
                  >
                    {formatPhone(reservation.customer.phone)}
                  </AppText>
                </Field>
                {reservation.customer.email ? (
                  <Field label={t('reservations.detail.email')}>
                    <AppText
                      weight="semibold"
                      selectable
                      accessibilityRole="link"
                      onPress={() => openUrl(`mailto:${reservation.customer.email}`)}
                    >
                      {reservation.customer.email}
                    </AppText>
                  </Field>
                ) : null}
                <Field label={t('reservations.detail.note')}>
                  <AppText>{reservation.note || t('reservations.detail.noNote')}</AppText>
                </Field>
                {reservation.customer.userId === null ? (
                  <AppText variant="small" style={styles.muted}>
                    {t('reservations.detail.deletedAccount')}
                  </AppText>
                ) : null}
                {reservation.patientId ? (
                  <AppText
                    weight="semibold"
                    accessibilityRole="link"
                    onPress={() =>
                      navigation.navigate('Patient', { id: reservation.patientId as number })
                    }
                    style={styles.patientLink}
                  >
                    {t('reservations.detail.viewPatient')}
                  </AppText>
                ) : null}
              </Card>

              <Card style={styles.section}>
                <AppText variant="overline" style={styles.muted}>
                  {t('reservations.detail.appointment')}
                </AppText>
                {reservation.appointment ? (
                  <>
                    <Field label={t('reservations.detail.appointmentAt')}>
                      <AppText variant="h3">{when(reservation.appointment.startsAt)}</AppText>
                    </Field>
                    <View style={styles.status}>
                      <Badge
                        label={t(
                          `reservations.detail.appointmentStatus.${reservation.appointment.status}`
                        )}
                        tone="info"
                      />
                    </View>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="calendar-days"
                      label={t('reservations.detail.openAgenda')}
                      onPress={() =>
                        navigation.navigate('Agenda', {
                          date: localDay(reservation.appointment?.startsAt ?? '', timezone),
                        })
                      }
                    />
                  </>
                ) : (
                  <AppText style={styles.muted}>{t('reservations.detail.noAppointment')}</AppText>
                )}
              </Card>

              <Card style={styles.section}>
                <AppText variant="overline" style={styles.muted}>
                  {t('reservations.detail.dates')}
                </AppText>
                <Field label={t('reservations.detail.branch')}>
                  <AppText weight="semibold">{reservation.branch.name}</AppText>
                </Field>
                <Field label={t('reservations.detail.createdAt')}>
                  <AppText weight="semibold">{when(reservation.createdAt)}</AppText>
                </Field>
                <Field label={t('reservations.detail.expiresAt')}>
                  <AppText weight="semibold">{when(reservation.expiresAt)}</AppText>
                </Field>
                {reservation.confirmedAt ? (
                  <Field label={t('reservations.detail.confirmedAt')}>
                    <AppText weight="semibold">{when(reservation.confirmedAt)}</AppText>
                  </Field>
                ) : null}
                {reservation.resolvedAt ? (
                  <Field label={t('reservations.detail.resolvedAt')}>
                    <AppText weight="semibold">{when(reservation.resolvedAt)}</AppText>
                  </Field>
                ) : null}
                {reservation.rejectReason ? (
                  <Field label={t('reservations.detail.rejectReason')}>
                    <AppText>{reservation.rejectReason}</AppText>
                  </Field>
                ) : null}
              </Card>
            </>
          ) : (
            <ErrorNote message={error} />
          )}
        </ScrollView>

        <Modal
          open={dialog === 'reject'}
          title={t('reservations.rejectDialog.title')}
          onClose={() => setDialog(null)}
        >
          <View style={styles.form}>
            <AppText style={styles.muted}>{t('reservations.rejectDialog.text')}</AppText>
            <TextField
              label={t('reservations.rejectDialog.reason')}
              placeholder={t('reservations.rejectDialog.placeholder')}
              multiline
              maxLength={200}
              value={reason}
              onChangeText={setReason}
              error={submitted && !reasonOk ? t('reservations.rejectDialog.error') : undefined}
            />
            <ErrorNote message={dialogError} />
            <View style={styles.footer}>
              <Button variant="ghost" label={t('common.cancel')} onPress={() => setDialog(null)} />
              <Button
                variant="dark"
                label={t('reservations.rejectDialog.confirm')}
                disabled={busy}
                onPress={reject}
              />
            </View>
          </View>
        </Modal>

        <Modal
          open={dialog === 'extend'}
          title={t('reservations.extendDialog.title')}
          onClose={() => setDialog(null)}
        >
          <View style={styles.form}>
            <AppText style={styles.muted}>{t('reservations.extendDialog.text')}</AppText>
            <View style={styles.presets}>
              {PRESETS.map((preset) => (
                <Button
                  key={preset}
                  size="sm"
                  variant={hours === String(preset) ? 'dark' : 'secondary'}
                  label={t(`reservations.extendDialog.presets.${preset}`)}
                  onPress={() => setHours(String(preset))}
                />
              ))}
            </View>
            <TextField
              label={t('reservations.extendDialog.hours')}
              keyboardType="number-pad"
              maxLength={3}
              value={hours}
              onChangeText={setHours}
              error={
                submitted && hoursValue === null ? t('reservations.extendDialog.error') : undefined
              }
            />
            <ErrorNote message={dialogError} />
            <View style={styles.footer}>
              <Button variant="ghost" label={t('common.cancel')} onPress={() => setDialog(null)} />
              <Button
                variant="dark"
                label={t('reservations.extendDialog.confirm')}
                disabled={busy}
                onPress={extend}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="small" style={styles.muted}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40, gap: 16 },
    skeleton: { height: 288, borderRadius: radius.lg },
    status: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    muted: { color: colors.muted },
    actions: { gap: 10 },
    pair: { flexDirection: 'row', gap: 10 },
    half: { flex: 1 },
    patientLink: { color: colors.accentText },
    section: { gap: 12 },
    product: { flexDirection: 'row', gap: 14 },
    photo: {
      width: 80,
      height: 80,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    image: { width: '100%', height: '100%' },
    productInfo: { flex: 1, gap: 2 },
    tabular: { fontVariant: ['tabular-nums'] },
    field: { gap: 2 },
    form: { gap: 16 },
    presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  })
);
