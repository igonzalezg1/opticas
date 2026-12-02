import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { LeadStatus, LeadView } from '../../core/models/portal';
import { useAuth } from '../../core/services/auth';
import { RootStackParamList } from '../../core/services/navigation';
import { portalApi } from '../../core/services/portal-api';
import { useToasts } from '../../core/services/toast';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { usePaged } from '../../core/services/use-paged';
import { apiErrorMessage } from '../../core/utils/format';
import { formatPhone, whatsappLink } from '../../core/utils/mexico';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Segmented } from '../../shared/components/segmented/segmented';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';

type Tab = LeadStatus | 'all';

const PAGE_SIZE = 20;
const STATUS_TONES = { new: 'warning', contacted: 'info', closed: 'neutral' } as const;

/** Personas que escribieron desde el portal sin apartar: mensaje, producto de interés y seguimiento. */
export function LeadsPage() {
  const t = useT();
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const canWrite = ['owner', 'seller'].includes(user?.role ?? '');

  const [tab, setTab] = useState<Tab>('new');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<Record<number, LeadView>>({});
  const [removed, setRemoved] = useState<number[]>([]);

  const fetchPage = useCallback(
    (page: number) =>
      portalApi.leads({ status: tab === 'all' ? undefined : tab, page, limit: PAGE_SIZE }),
    [tab]
  );
  const list = usePaged(fetchPage);
  useLiveRefresh(['lead.created'], list.refreshAll);

  useEffect(() => {
    setOverrides({});
    setRemoved([]);
  }, [fetchPage]);

  const items = list.items
    .filter((lead) => !removed.includes(lead.id))
    .map((lead) => overrides[lead.id] ?? lead);

  const openWhatsapp = (lead: LeadView) =>
    Linking.openURL(
      whatsappLink(
        lead.phone,
        t('reservations.leads.whatsappText', {
          name: lead.name,
          optica: user?.optica?.name ?? '',
        })
      )
    ).catch(() => undefined);

  const setStatus = async (lead: LeadView, status: LeadStatus) => {
    if (busyId !== null) return;
    setBusyId(lead.id);
    try {
      const updated = await portalApi.updateLead(lead.id, status);
      if (tab !== 'all' && tab !== updated.status) setRemoved((current) => [...current, lead.id]);
      else setOverrides((current) => ({ ...current, [lead.id]: updated }));
      toasts.success(t('reservations.leads.updated'));
    } catch (reason) {
      toasts.error(apiErrorMessage(reason));
    } finally {
      setBusyId(null);
    }
  };

  const header = (
    <View style={styles.header}>
      <Segmented<Tab>
        accessibilityLabel={t('reservations.leads.tabs.label')}
        value={tab}
        small
        options={[
          { value: 'new', label: t('reservations.leads.tabs.new') },
          { value: 'contacted', label: t('reservations.leads.tabs.contacted') },
          { value: 'closed', label: t('reservations.leads.tabs.closed') },
          { value: 'all', label: t('reservations.leads.tabs.all') },
        ]}
        onChange={setTab}
      />
      <ErrorNote message={list.error} />
    </View>
  );

  const empty = list.loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : list.error ? null : (
    <Card style={styles.empty}>
      <AppText variant="h3">{t('reservations.leads.empty')}</AppText>
      <AppText style={styles.muted}>{t('reservations.leads.emptyText')}</AppText>
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('reservations.leads.title')} subtitle={t('reservations.leads.lead')} />
        <FlatList
          data={list.loading ? [] : items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          ListHeaderComponent={header}
          ListEmptyComponent={empty ?? undefined}
          ItemSeparatorComponent={Separator}
          renderItem={({ item: lead }) => (
            <Card style={styles.card}>
              <View style={styles.titleRow}>
                <AppText variant="h3" style={styles.name} numberOfLines={2}>
                  {lead.name}
                </AppText>
                <Badge
                  label={t(`reservations.leads.status.${lead.status}`)}
                  tone={STATUS_TONES[lead.status]}
                />
              </View>
              <AppText variant="small" style={styles.muted}>
                <AppText
                  variant="small"
                  accessibilityRole="link"
                  onPress={() => Linking.openURL(`tel:${lead.phone}`).catch(() => undefined)}
                  style={styles.link}
                >
                  {formatPhone(lead.phone)}
                </AppText>
                {lead.email ? ` · ${lead.email}` : ''}
                {lead.branch ? ` · ${lead.branch.name}` : ''}
              </AppText>
              <AppText style={!lead.message ? styles.muted : undefined}>
                {lead.message || t('reservations.leads.noMessage')}
              </AppText>
              {lead.product ? (
                <AppText variant="small" style={styles.muted}>
                  {t('reservations.leads.about')}:{' '}
                  <AppText
                    variant="small"
                    weight="semibold"
                    accessibilityRole="link"
                    style={styles.link}
                    onPress={() => navigation.navigate('Product', { id: lead.product?.id })}
                  >
                    {lead.product.name}
                  </AppText>
                </AppText>
              ) : null}
              <View style={styles.actions}>
                <Button
                  size="sm"
                  variant="secondary"
                  icon="chat-bubble-left-right"
                  label={t('reservations.leads.whatsapp')}
                  onPress={() => openWhatsapp(lead)}
                />
                {canWrite && lead.status === 'new' ? (
                  <Button
                    size="sm"
                    variant="dark"
                    label={t('reservations.leads.markContacted')}
                    disabled={busyId === lead.id}
                    onPress={() => setStatus(lead, 'contacted')}
                  />
                ) : null}
                {canWrite ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    label={t(
                      lead.status === 'closed'
                        ? 'reservations.leads.reopen'
                        : 'reservations.leads.close'
                    )}
                    disabled={busyId === lead.id}
                    onPress={() => setStatus(lead, lead.status === 'closed' ? 'new' : 'closed')}
                  />
                ) : null}
              </View>
            </Card>
          )}
          ListFooterComponent={
            list.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.brandText} />
            ) : undefined
          }
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.5}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
        />
      </SafeAreaView>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 14, marginBottom: 16 },
    separator: { height: 12 },
    skeletons: { gap: 12 },
    skeleton: { height: 128, borderRadius: radius.lg },
    empty: { gap: 8 },
    muted: { color: colors.muted },
    link: { color: colors.brandText },
    more: { marginVertical: 20 },
    card: { gap: 10 },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    name: { flex: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  })
);
