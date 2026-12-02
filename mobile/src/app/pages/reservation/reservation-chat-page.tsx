import { RouteProp, useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { StaffReservationDetail } from '../../core/models/portal';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { portalApi } from '../../core/services/portal-api';
import { apiErrorMessage } from '../../core/utils/format';
import { isChatClosed } from '../../core/utils/reservation-chat';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { ReservationChat } from '../../shared/components/reservation-chat/reservation-chat';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { gutter, radius, themed } from '../../shared/theme';
import type { CatalogParamList } from '../catalog.routes';

const DEFAULT_TIMEZONE = 'America/Mexico_City';

/** Chat a pantalla completa con la persona que apartó. */
export function ReservationChatPage() {
  const t = useT();
  const { user } = useAuth();
  const id = useRoute<RouteProp<CatalogParamList, 'ReservationChat'>>().params.id;
  const canWrite = ['owner', 'seller'].includes(user?.role ?? '');

  const [reservation, setReservation] = useState<StaffReservationDetail | null>(null);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [loaded, branches] = await Promise.all([
        portalApi.reservation(id),
        api.branches().catch(() => []),
      ]);
      setReservation(loaded);
      setTimezone(
        branches.find((branch) => branch.id === loaded.branch.id)?.timezone ?? DEFAULT_TIMEZONE
      );
    } catch (failure) {
      setError(apiErrorMessage(failure));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <PageHeader
            title={
              reservation
                ? t('reservations.chat.title', { name: reservation.customer.name })
                : t('reservations.detail.folio')
            }
            subtitle={t('reservations.chat.subtitle')}
          />
          {reservation ? (
            <ReservationChat
              reservationId={id}
              timezone={timezone}
              canWrite={canWrite}
              closed={isChatClosed(reservation, Date.now())}
            />
          ) : error ? (
            <View style={styles.state}>
              <ErrorNote message={error} />
              <Button size="sm" variant="secondary" label={t('common.retry')} onPress={load} />
            </View>
          ) : (
            <View style={styles.state}>
              <Skeleton style={styles.skeleton} />
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    state: { gap: 12, paddingHorizontal: gutter },
    skeleton: { height: 96, borderRadius: radius.lg },
  })
);
