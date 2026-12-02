import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { Branch } from '../../core/models/models';
import { CashSessionDetail } from '../../core/models/money';
import { api } from '../../core/services/api';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { formatDateTime } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { cashText } from '../../shared/components/money-cash-summary/cash-text';
import { MoneyCashSummary } from '../../shared/components/money-cash-summary/money-cash-summary';
import { shareText } from '../../shared/components/money-print/money-print';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';

/** Un corte de caja, listo para compartir. */
export function CashSessionPage() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'CashSession'>>().params;
  const [session, setSession] = useState<CashSessionDetail | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .branches()
      .then(setBranches)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    setError('');
    moneyApi
      .cashSession(id)
      .then(setSession)
      .catch((reason: unknown) => setError(moneyErrorMessage(reason)))
      .finally(() => setLoading(false));
  }, [id]);

  const zone =
    branches.find((branch) => branch.id === session?.branch.id)?.timezone ?? 'America/Mexico_City';

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('cash.session.title')} subtitle={session?.branch.name} />
        <ScrollView contentContainerStyle={styles.scroll}>
          {loading ? (
            <Skeleton style={styles.skeleton} />
          ) : error ? (
            <ErrorNote message={error} />
          ) : session ? (
            <View style={styles.stack}>
              <Button
                variant="secondary"
                icon="share"
                label={t('cash.session.share')}
                onPress={() => shareText(cashText(session, zone), t('cash.session.title'))}
              />
              <View style={styles.dates}>
                <View>
                  <AppText variant="overline" style={styles.muted}>
                    {t('cash.session.opened')}
                  </AppText>
                  <AppText weight="semibold">{formatDateTime(session.openedAt, zone)}</AppText>
                  <AppText variant="small" style={styles.muted}>
                    {t('cash.session.openedBy')}: {session.openedBy.name}
                  </AppText>
                </View>
                <View>
                  <AppText variant="overline" style={styles.muted}>
                    {t('cash.session.closed')}
                  </AppText>
                  {session.closedAt ? (
                    <>
                      <AppText weight="semibold">{formatDateTime(session.closedAt, zone)}</AppText>
                      <AppText variant="small" style={styles.muted}>
                        {t('cash.session.closedBy')}: {session.closedBy?.name}
                      </AppText>
                    </>
                  ) : (
                    <>
                      <AppText weight="semibold">{t('cash.session.stillOpen')}</AppText>
                      <Button
                        size="sm"
                        variant="secondary"
                        label={t('cash.session.goToCash')}
                        onPress={() => navigation.navigate('Cash')}
                      />
                    </>
                  )}
                </View>
              </View>
              <MoneyCashSummary
                session={session}
                zone={zone}
                onOpenSale={(saleId) => navigation.navigate('Sale', { id: saleId })}
              />
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    stack: { gap: 16 },
    skeleton: { height: 240, borderRadius: radius.lg },
    dates: { gap: 14 },
    muted: { color: colors.muted },
  })
);
