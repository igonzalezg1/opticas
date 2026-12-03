import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { UserNotification } from '../../core/models/inbox';
import { useInbox } from '../../core/services/inbox';
import { RootStackParamList } from '../../core/services/navigation';
import { elapsed, notificationIcon } from '../../core/utils/inbox';
import { notificationDestination } from '../../core/utils/inbox-destination';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';

function elapsedLabel(t: ReturnType<typeof useT>, iso: string): string {
  const { unit, value } = elapsed(iso, Date.now());
  switch (unit) {
    case 'now':
      return t('inbox.elapsed.now');
    case 'minutes':
      return t('inbox.elapsed.minutes', { value });
    case 'hours':
      return tCount('inbox.elapsed.hours', value);
    case 'days':
      return tCount('inbox.elapsed.days', value);
    default:
      return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));
  }
}

/** Notificaciones del personal: toca una para marcarla leída e ir a lo que avisa. */
export function NotificationsPage() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const inbox = useInbox();
  const { load, loadMore, markRead, markAllRead, setPanelOpen } = inbox;
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setPanelOpen(true);
      return () => setPanelOpen(false);
    }, [setPanelOpen])
  );

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const open = (item: UserNotification) => {
    markRead(item);
    const destination = notificationDestination(item);
    if (
      destination.name === 'Today' ||
      destination.name === 'Reservations' ||
      destination.name === 'Sales'
    ) {
      navigation.navigate('Tabs', { screen: destination.name });
      return;
    }
    navigation.navigate(destination.name, destination.params as never);
  };

  const empty = inbox.loading ? (
    <View style={styles.skeletons} accessibilityLabel={t('inbox.loading')}>
      {[1, 2, 3, 4].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : inbox.error ? null : (
    <Card style={styles.empty}>
      <AppText variant="h3">{t('inbox.empty')}</AppText>
      <AppText style={styles.muted}>{t('inbox.emptyHint')}</AppText>
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('inbox.title')} />
        <FlatList
          data={inbox.loading ? [] : inbox.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          ListHeaderComponent={
            <View style={styles.header}>
              <ErrorNote message={inbox.error} />
              {inbox.unread > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  label={t('inbox.markAll')}
                  onPress={() => markAllRead()}
                  style={styles.markAll}
                />
              ) : null}
            </View>
          }
          ListEmptyComponent={empty ?? undefined}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <Card
              onPress={() => open(item)}
              accessibilityLabel={`${item.title}. ${item.body}`}
              style={styles.card}
            >
              <View style={styles.row}>
                <View style={styles.icon}>
                  <Icon name={notificationIcon(item)} size={20} color={colors.brandText} />
                </View>
                <View style={styles.text}>
                  <AppText weight={item.readAt ? 'medium' : 'bold'} numberOfLines={2}>
                    {item.title}
                  </AppText>
                  {item.body ? (
                    <AppText variant="small" style={styles.muted} numberOfLines={3}>
                      {item.body}
                    </AppText>
                  ) : null}
                  <AppText variant="small" style={styles.subtle}>
                    {elapsedLabel(t, item.createdAt)}
                  </AppText>
                </View>
                {!item.readAt ? (
                  <View style={styles.dot} accessibilityLabel={t('inbox.unreadDot')} />
                ) : null}
              </View>
            </Card>
          )}
          ListFooterComponent={
            inbox.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.brandText} />
            ) : undefined
          }
          onEndReached={() => loadMore()}
          onEndReachedThreshold={0.5}
          refreshing={refreshing}
          onRefresh={refresh}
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
    header: { gap: 12, marginBottom: 12 },
    markAll: { alignSelf: 'flex-start' },
    separator: { height: 10 },
    skeletons: { gap: 10 },
    skeleton: { height: 84, borderRadius: radius.lg },
    empty: { gap: 8 },
    muted: { color: colors.muted },
    subtle: { color: colors.subtle },
    more: { marginVertical: 20 },
    card: { padding: 14 },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    icon: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.accentSoft,
    },
    text: { flex: 1, gap: 2 },
    dot: {
      width: 10,
      height: 10,
      marginTop: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
    },
  })
);
