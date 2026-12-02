import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { locale } from '../../../core/i18n/i18n';
import { useT } from '../../../core/i18n/use-t';
import { clockTime } from '../../../core/utils/dates';
import { ChatMessage } from '../../../core/models/portal';
import { ChatMessageEvent, ChatReadEvent } from '../../../core/models/realtime';
import { useInbox } from '../../../core/services/inbox';
import { useLiveRefresh } from '../../../core/services/live-refresh';
import { useRealtime, useRealtimeStatus } from '../../../core/services/realtime';
import { portalApi } from '../../../core/services/portal-api';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import {
  CHAT_MAX_LENGTH,
  ChatEntry,
  groupByDay,
  isSendable,
  localDay,
  mergeMessages,
} from '../../../core/utils/reservation-chat';
import { colors } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';
import { Skeleton } from '../skeleton/skeleton';
import { styles } from './reservation-chat.styles';
import { useScreenActive } from './use-screen-active';

const QUICK_REPLIES = ['held', 'ready', 'prescription', 'schedule'] as const;
const STICK_DISTANCE = 96;

type Row =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'message'; key: string; entry: ChatEntry; startsGroup: boolean };

interface Props {
  reservationId: number;
  timezone: string;
  canWrite: boolean;
  closed: boolean;
}

function dayLabel(key: string, startsAt: string, timeZone: string, t: (key: string) => string) {
  const now = Date.now();
  if (key === localDay(new Date(now).toISOString(), timeZone)) return t('reservations.chat.today');
  if (key === localDay(new Date(now - 86_400_000).toISOString(), timeZone)) {
    return t('reservations.chat.yesterday');
  }
  const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
  try {
    return new Intl.DateTimeFormat(locale(), { ...options, timeZone }).format(new Date(startsAt));
  } catch {
    return new Intl.DateTimeFormat(locale(), options).format(new Date(startsAt));
  }
}

/** Chat del apartado con la persona: burbujas, envío optimista y mensajes nuevos en vivo. */
export function ReservationChat({ reservationId, timezone, canWrite, closed }: Props) {
  const t = useT();
  const active = useScreenActive();
  const status = useRealtimeStatus();
  const { watchChat } = useInbox();
  const listRef = useRef<FlatList<Row>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [serverClosed, setServerClosed] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const [draft, setDraft] = useState('');

  const entriesRef = useRef<ChatEntry[]>([]);
  const generation = useRef(0);
  const syncing = useRef(false);
  const skippedEcho = useRef(false);
  const tempId = useRef(0);
  const stick = useRef(true);

  const update = useCallback((change: (current: ChatEntry[]) => ChatEntry[]) => {
    entriesRef.current = change(entriesRef.current);
    setEntries(entriesRef.current);
  }, []);

  const scrollToEnd = useCallback(() => {
    stick.current = true;
    setUnseen(false);
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const start = useCallback(async () => {
    const current = ++generation.current;
    update(() => []);
    setLoading(true);
    setLoadError('');
    setSendError('');
    setServerClosed(false);
    setUnseen(false);
    stick.current = true;
    try {
      const messages = await portalApi.staffReservationMessages(reservationId);
      if (current !== generation.current) return;
      update(() => mergeMessages([], messages));
    } catch (reason) {
      if (current === generation.current) setLoadError(apiErrorMessage(reason));
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [reservationId, update]);

  useEffect(() => {
    start();
  }, [start]);

  useEffect(() => {
    if (!active) return;
    return watchChat(reservationId);
  }, [active, watchChat, reservationId]);

  const ready = !loading && !loadError;

  const absorb = useCallback(
    (messages: ChatMessage[]) => {
      const known = new Set(entriesRef.current.map((entry) => entry.id));
      const arrived = messages.some((message) => !known.has(message.id));
      update((items) => mergeMessages(items, messages));
      if (arrived && !stick.current) setUnseen(true);
    },
    [update]
  );

  const sync = useCallback(async () => {
    if (!ready || syncing.current) return;
    const current = generation.current;
    syncing.current = true;
    try {
      const messages = await portalApi.staffReservationMessages(reservationId);
      if (current === generation.current) absorb(messages);
    } catch {
      // La siguiente reconexión o consulta lo reintenta.
    } finally {
      syncing.current = false;
    }
  }, [ready, reservationId, absorb]);

  useLiveRefresh([], sync);

  const markSeen = useCallback(
    async (lastId: number) => {
      try {
        await portalApi.staffReservationMessages(reservationId, lastId);
      } catch {
        // Quedan por leer hasta la próxima vez que se abra.
      }
    },
    [reservationId]
  );

  useRealtime('chat.message', (event: ChatMessageEvent) => {
    if (event.reservationId !== reservationId || !ready) return;
    if (entriesRef.current.some((entry) => entry.id === event.message.id)) return;
    if (
      event.message.sender === 'optica' &&
      entriesRef.current.some((entry) => entry.delivery === 'sending')
    ) {
      skippedEcho.current = true;
      return;
    }
    absorb([event.message]);
    if (event.message.sender === 'customer' && active) markSeen(event.message.id);
  });

  useRealtime('chat.read', (event: ChatReadEvent) => {
    if (event.reservationId !== reservationId || event.reader !== 'customer') return;
    const readAt = new Date().toISOString();
    update((items) =>
      items.map((entry) =>
        entry.sender === 'optica' &&
        entry.delivery === 'sent' &&
        entry.id <= event.upToId &&
        !entry.readAt
          ? { ...entry, readAt }
          : entry
      )
    );
  });

  const rows = useMemo<Row[]>(() => {
    const result: Row[] = [];
    for (const day of groupByDay(entries, timezone)) {
      result.push({
        kind: 'day',
        key: `day-${day.key}`,
        label: dayLabel(day.key, day.startsAt, timezone, t),
      });
      day.entries.forEach((entry, index) => {
        const before = day.entries[index - 1];
        result.push({
          kind: 'message',
          key: `message-${entry.id}`,
          entry,
          startsGroup:
            !before || before.sender !== entry.sender || before.senderName !== entry.senderName,
        });
      });
    }
    return result;
  }, [entries, timezone, t]);

  const lastOwnReadId = useMemo(() => {
    const own = entries.filter((entry) => entry.sender === 'optica' && entry.delivery === 'sent');
    return own.length ? own[own.length - 1].id : null;
  }, [entries]);

  const isClosed = closed || serverClosed;
  const draftLength = draft.trim().length;
  const tooLong = draftLength > CHAT_MAX_LENGTH;
  const canSend = isSendable(draft);

  const deliver = async (body: string) => {
    const current = generation.current;
    const temp: ChatEntry = {
      id: --tempId.current,
      sender: 'optica',
      senderName: t('reservations.chat.you'),
      body,
      readAt: null,
      createdAt: new Date().toISOString(),
      delivery: 'sending',
    };
    update((items) => [...items, temp]);
    scrollToEnd();
    try {
      const sent = await portalApi.sendStaffReservationMessage(reservationId, body);
      if (current !== generation.current) return;
      update((items) =>
        mergeMessages(
          items.filter((item) => item.id !== temp.id),
          [sent]
        )
      );
      scrollToEnd();
      if (skippedEcho.current) {
        skippedEcho.current = false;
        sync();
      }
    } catch (reason) {
      if (current !== generation.current) return;
      if (apiErrorCode(reason) === 'CHAT_CLOSED') {
        setServerClosed(true);
        update((items) => items.filter((item) => item.id !== temp.id));
        setDraft((value) => value || body);
        return;
      }
      setSendError(apiErrorMessage(reason));
      update((items) =>
        items.map((item) => (item.id === temp.id ? { ...item, delivery: 'failed' } : item))
      );
    }
  };

  const send = () => {
    const body = draft.trim();
    if (!canWrite || isClosed || !isSendable(body)) return;
    setDraft('');
    setSendError('');
    deliver(body);
  };

  const retry = (entry: ChatEntry) => {
    update((items) => items.filter((item) => item.id !== entry.id));
    deliver(entry.body);
  };

  const discard = (entry: ChatEntry) => {
    update((items) => items.filter((item) => item.id !== entry.id));
  };

  const applyQuickReply = (key: string) => {
    const text = t(`reservations.chat.quick.${key}.text`);
    setDraft((value) => (value.trim() ? `${value.trim()} ${text}` : text));
    setSendError('');
    inputRef.current?.focus();
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const distance = contentSize.height - contentOffset.y - layoutMeasurement.height;
    stick.current = distance < STICK_DISTANCE;
    if (stick.current) setUnseen(false);
  };

  const followEnd = () => {
    if (stick.current) listRef.current?.scrollToEnd({ animated: false });
  };

  const renderRow = ({ item }: { item: Row }) => {
    if (item.kind === 'day') {
      return (
        <View style={styles.dayRow}>
          <View style={styles.dayChip}>
            <AppText variant="small" style={styles.dayText}>
              {item.label}
            </AppText>
          </View>
        </View>
      );
    }
    const { entry, startsGroup } = item;
    const mine = entry.sender === 'optica';
    return (
      <View
        style={[
          styles.message,
          mine ? styles.mine : styles.theirs,
          startsGroup ? styles.groupStart : styles.grouped,
        ]}
      >
        {mine && startsGroup ? (
          <AppText variant="small" style={styles.sender}>
            {entry.senderName}
          </AppText>
        ) : null}
        <View
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
            entry.delivery === 'sending' && styles.bubbleSending,
          ]}
        >
          <AppText style={[styles.bubbleText, mine ? styles.textMine : styles.textTheirs]}>
            {entry.body}
          </AppText>
        </View>
        <View style={styles.meta}>
          {entry.delivery === 'sending' ? (
            <AppText style={styles.metaText}>{t('reservations.chat.sending')}</AppText>
          ) : entry.delivery === 'failed' ? (
            <>
              <AppText style={styles.failed}>{t('reservations.chat.failed')}</AppText>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => retry(entry)}>
                <AppText weight="semibold" style={styles.metaLink}>
                  {t('reservations.chat.retry')}
                </AppText>
              </Pressable>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => discard(entry)}>
                <AppText weight="semibold" style={styles.metaText}>
                  {t('reservations.chat.discard')}
                </AppText>
              </Pressable>
            </>
          ) : (
            <AppText style={styles.metaText}>
              {clockTime(entry.createdAt, timezone)}
              {entry.id === lastOwnReadId
                ? ` · ${
                    entry.readAt ? t('reservations.chat.read') : t('reservations.chat.delivered')
                  }`
                : ''}
            </AppText>
          )}
        </View>
      </View>
    );
  };

  const body = loading ? (
    <View style={styles.skeletons} accessibilityLabel={t('reservations.chat.loading')}>
      <Skeleton style={styles.skeletonLeft} />
      <Skeleton style={styles.skeletonRight} />
      <Skeleton style={styles.skeletonWide} />
    </View>
  ) : loadError ? (
    <View style={styles.errorBox}>
      <ErrorNote message={loadError} />
      <Button size="sm" variant="secondary" label={t('common.retry')} onPress={start} />
    </View>
  ) : entries.length === 0 ? (
    <View style={styles.center}>
      <AppText variant="h3">{t('reservations.chat.empty')}</AppText>
      <AppText style={styles.muted}>
        {canWrite && !isClosed
          ? t('reservations.chat.emptyWrite')
          : t('reservations.chat.emptyRead')}
      </AppText>
    </View>
  ) : (
    <FlatList
      ref={listRef}
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={renderRow}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      accessibilityLabel={t('reservations.chat.log')}
      onScroll={onScroll}
      scrollEventThrottle={64}
      onContentSizeChange={followEnd}
      onLayout={followEnd}
    />
  );

  return (
    <View style={styles.root}>
      {status !== 'online' && ready ? (
        <View style={styles.offline} accessibilityRole="alert">
          <AppText variant="small" style={styles.offlineText}>
            {t('realtime.reconnecting')}
          </AppText>
        </View>
      ) : null}
      <View style={styles.listWrap}>
        {body}
        {unseen ? (
          <Button
            size="sm"
            variant="dark"
            icon="chevron-down"
            label={t('reservations.chat.newMessages')}
            onPress={scrollToEnd}
            style={styles.newMessages}
          />
        ) : null}
      </View>

      <View style={styles.footer}>
        {!canWrite ? (
          <View style={styles.note}>
            <AppText style={styles.noteText}>{t('reservations.chat.readOnly')}</AppText>
          </View>
        ) : isClosed ? (
          <View style={styles.note}>
            <AppText style={styles.noteText}>{t('reservations.chat.closed')}</AppText>
          </View>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.chips}
              accessibilityLabel={t('reservations.chat.quickLabel')}
            >
              {QUICK_REPLIES.map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  style={styles.chip}
                  onPress={() => applyQuickReply(key)}
                >
                  <AppText weight="medium" style={styles.chipText}>
                    {t(`reservations.chat.quick.${key}.label`)}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
            <ErrorNote message={sendError} />
            <View style={styles.composer}>
              <TextInput
                ref={inputRef}
                style={[styles.input, tooLong && styles.inputInvalid]}
                multiline
                value={draft}
                onChangeText={(value) => {
                  setDraft(value);
                  setSendError('');
                }}
                placeholder={t('reservations.chat.placeholder')}
                placeholderTextColor={colors.subtle}
                accessibilityLabel={t('reservations.chat.label')}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('reservations.chat.send')}
                accessibilityState={{ disabled: !canSend || tooLong }}
                disabled={!canSend || tooLong}
                onPress={send}
                style={[styles.send, (!canSend || tooLong) && styles.sendDisabled]}
              >
                <Icon name="paper-airplane" size={20} color={colors.onAccent} />
              </Pressable>
            </View>
            {tooLong ? (
              <AppText style={styles.fieldError}>{t('reservations.chat.tooLong')}</AppText>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}
