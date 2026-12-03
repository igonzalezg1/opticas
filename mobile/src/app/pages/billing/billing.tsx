import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BillingInterval, BillingStatus, Plan, PlanCatalog } from '../../core/models/models';
import { useT } from '../../core/i18n/use-t';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import {
  billingNotice,
  cardBrand,
  INTERVAL_OPTIONS,
  intervalWord,
  isFree,
  isUpgrade,
  localizedPlan,
  localizedPlans,
  money,
  planName,
  seatsLabel,
} from '../../core/utils/billing';
import { longDate } from '../../core/utils/dates';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ConektaCard } from '../../shared/components/conekta-card/conekta-card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { Screen } from '../../shared/components/screen/screen';
import { Segmented } from '../../shared/components/segmented/segmented';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors } from '../../shared/theme';
import { BillingNotice } from '../../shared/components/billing-notice/billing-notice';
import { styles } from './billing.styles';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

const STATUS: Record<
  BillingStatus['status'],
  { labelKey: string; tone: 'success' | 'info' | 'warning' | 'danger' }
> = {
  trialing: { labelKey: 'billing.status.trialing', tone: 'info' },
  active: { labelKey: 'billing.status.active', tone: 'success' },
  past_due: { labelKey: 'billing.status.pastDue', tone: 'danger' },
  canceled: { labelKey: 'billing.status.canceled', tone: 'warning' },
  expired: { labelKey: 'billing.status.expired', tone: 'danger' },
};

const periodWord = (t: ReturnType<typeof useT>, interval: BillingInterval) =>
  t(interval === 'year' ? 'billing.yearly' : 'billing.monthly');

const everyWord = (t: ReturnType<typeof useT>, interval: BillingInterval) =>
  t(interval === 'year' ? 'billing.everyYear' : 'billing.everyMonth');

/** Lo que se está pagando: alta con un plan o solo cambiar la tarjeta. */
type Checkout = { kind: 'subscribe'; plan: Plan; interval: BillingInterval } | { kind: 'card' };

/**
 * Plan y facturación: estado de la prueba o del plan, cuentas usadas, tarjeta, cobros y, para el
 * dueño, contratar, cambiar de plan, cambiar la tarjeta o cancelar. La tarjeta se captura
 * con el formulario de Conekta.
 */
export function BillingPage() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toasts = useToasts();
  const isAdmin = useAuth().user?.role === 'owner';

  const [catalog, setCatalog] = useState<PlanCatalog | null>(null);
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [interval, setInterval] = useState<BillingInterval>('month');
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [confirm, setConfirm] = useState<{ plan: Plan; interval: BillingInterval } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    setLoadError('');
    return Promise.all([api.plans(), api.billing()])
      .then(([plans, billing]) => {
        setCatalog(plans);
        setStatus(billing);
        setInterval(billing.nextInterval);
      })
      .catch((reason: unknown) => setLoadError(apiErrorMessage(reason)));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const run = (action: () => Promise<BillingStatus>, done: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    action()
      .then((next) => {
        setStatus(next);
        setCheckout(null);
        setConfirm(null);
        setCancelOpen(false);
        toasts.success(done);
      })
      .catch((reason: unknown) => setError(apiErrorMessage(reason)))
      .finally(() => setBusy(false));
  };

  const onToken = (tokenId: string) => {
    if (!checkout) return;
    if (checkout.kind === 'card') {
      run(() => api.updateCard(tokenId), t('billing.toast.cardUpdated'));
    } else {
      const { plan, interval: chosen } = checkout;
      run(
        () => api.subscribe({ plan: plan.key, interval: chosen, tokenId }),
        t('billing.toast.subscribed', { plan: localizedPlan(plan).name })
      );
    }
  };

  /** Hay suscripción en Conekta a la que se le puede cambiar el plan. */
  const subscribed =
    !!status && !!status.card && status.status !== 'canceled' && status.status !== 'expired';

  const choose = (plan: Plan) => {
    setError('');
    if (subscribed) setConfirm({ plan, interval });
    else setCheckout({ kind: 'subscribe', plan, interval });
  };

  const header = (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        hitSlop={8}
        onPress={() => (checkout ? setCheckout(null) : navigation.goBack())}
        style={({ pressed }) => [styles.round, pressed && styles.pressed]}
      >
        <Icon name="chevron-left" size={20} color={colors.text} />
      </Pressable>
      <View style={styles.flex}>
        <AppText variant="h2" accessibilityRole="header">
          {checkout
            ? checkout.kind === 'card'
              ? t('billing.title.changeCard')
              : t('billing.title.payment')
            : t('billing.title.main')}
        </AppText>
        <AppText variant="small" style={styles.muted}>
          {checkout ? t('billing.subtitle.payment') : t('billing.subtitle.main')}
        </AppText>
      </View>
    </View>
  );

  if (!catalog || !status) {
    return (
      <Screen tone="surface">
        <SafeAreaView style={styles.screen} edges={['top']}>
          {header}
          <View style={styles.scroll}>
            {loadError ? (
              <Card style={styles.card}>
                <ErrorNote message={loadError} />
                <Button variant="secondary" label={t('common.retry')} onPress={() => load()} />
              </Card>
            ) : (
              <>
                <Skeleton style={styles.skeletonTall} />
                <Skeleton style={styles.skeletonPlans} />
              </>
            )}
          </View>
        </SafeAreaView>
      </Screen>
    );
  }

  if (checkout) {
    return (
      <Screen tone="surface">
        <SafeAreaView style={styles.screen} edges={['top']}>
          {header}
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {checkout.kind === 'subscribe' ? (
              <CheckoutSummary plan={checkout.plan} interval={checkout.interval} status={status} />
            ) : (
              <AppText style={styles.muted}>{t('billing.checkout.newCard')}</AppText>
            )}
            <ErrorNote message={error} />
            {catalog.simulated || catalog.publicKey ? (
              <View pointerEvents={busy ? 'none' : 'auto'} style={busy && styles.dim}>
                <ConektaCard
                  publicKey={catalog.publicKey}
                  simulated={catalog.simulated}
                  onToken={onToken}
                />
              </View>
            ) : (
              <ErrorNote message={t('billing.checkout.unavailable')} />
            )}
            {busy ? (
              <AppText style={[styles.muted, styles.center]}>
                {t('billing.checkout.processing')}
              </AppText>
            ) : null}
            <View style={styles.secure}>
              <Icon name="lock-closed" size={14} color={colors.muted} />
              <AppText variant="small" style={[styles.muted, styles.flex]}>
                {t('billing.checkout.secure')}
              </AppText>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Screen>
    );
  }

  const notice = billingNotice(status);
  const free = isFree(status);
  const look = free
    ? { label: t('billing.current.noCost'), tone: 'success' as const }
    : { label: t(STATUS[status.status].labelKey), tone: STATUS[status.status].tone };
  const plans = localizedPlans(catalog.plans);
  const current = plans.find((plan) => plan.key === status.plan)!;
  const seatsMax = status.seats.max;
  const seatsShare = seatsMax ? Math.min(1, status.seats.used / seatsMax) : 0;
  const scheduled =
    status.nextPlan !== status.plan || status.nextInterval !== status.interval
      ? `${planName(catalog.plans, status.nextPlan)} ${periodWord(t, status.nextInterval)}`
      : null;

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        {header}
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load().finally(() => setRefreshing(false));
              }}
            />
          }
        >
          {notice ? <BillingNotice notice={notice} /> : null}

          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="overline" style={styles.muted}>
                  {t('billing.current.label')}
                </AppText>
                <AppText variant="h2">{free ? t('billing.current.free') : current.name}</AppText>
              </View>
              <Badge label={look.label} tone={look.tone} />
            </View>
            {free ? (
              <AppText style={styles.muted}>{t('billing.current.freeBody')}</AppText>
            ) : status.status === 'trialing' && !status.autoRenew ? (
              <AppText style={styles.muted}>
                {t('billing.current.trial', {
                  days: catalog.trialDays,
                  date: longDate(status.trialEndsAt, TZ),
                })}
              </AppText>
            ) : (
              <AppText style={styles.muted}>
                {money(current.prices[status.interval])} {intervalWord(status.interval)}
                {status.paidUntil
                  ? status.autoRenew
                    ? ` · ${t('billing.current.nextCharge', {
                        date: longDate(status.paidUntil, TZ),
                      })}`
                    : ` · ${t('billing.current.accessUntil', {
                        date: longDate(status.paidUntil, TZ),
                      })}`
                  : ''}
              </AppText>
            )}
            {scheduled && status.autoRenew ? (
              <AppText variant="small" style={styles.accent}>
                {t('billing.current.scheduled', { plan: scheduled })}
              </AppText>
            ) : null}

            <View style={styles.seats}>
              <View style={styles.row}>
                <Icon name="users" size={16} color={colors.muted} />
                <AppText weight="semibold" style={styles.flex}>
                  {t('billing.current.seats')}
                </AppText>
                <AppText weight="semibold">
                  {seatsMax
                    ? t('billing.current.seatsOf', { used: status.seats.used, max: seatsMax })
                    : t('billing.current.seatsUnlimited', { used: status.seats.used })}
                </AppText>
              </View>
              {seatsMax ? (
                <View style={styles.track}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${Math.max(4, seatsShare * 100)}%` },
                      seatsShare >= 1 && styles.fillFull,
                    ]}
                  />
                </View>
              ) : null}
            </View>

            {status.card ? (
              <View style={styles.row}>
                <Icon name="credit-card" size={16} color={colors.muted} />
                <AppText style={styles.flex}>
                  {t('billing.current.cardEnding', {
                    brand: cardBrand(status.card.brand),
                    last4: status.card.last4,
                  })}
                </AppText>
                {isAdmin ? (
                  <AppText
                    weight="semibold"
                    style={styles.link}
                    accessibilityRole="button"
                    onPress={() => {
                      setError('');
                      setCheckout({ kind: 'card' });
                    }}
                  >
                    {t('billing.current.changeCardLink')}
                  </AppText>
                ) : null}
              </View>
            ) : null}
          </Card>

          {!isAdmin && !free ? (
            <Card style={styles.card}>
              <AppText style={styles.muted}>{t('billing.current.adminOnly')}</AppText>
            </Card>
          ) : null}

          {free ? null : (
            <>
              <View style={styles.sectionRow}>
                <AppText variant="overline" style={[styles.muted, styles.flex]}>
                  {t('billing.plans.title')}
                </AppText>
              </View>
              <Segmented
                options={INTERVAL_OPTIONS}
                value={interval}
                onChange={setInterval}
                accessibilityLabel={t('billing.plans.period')}
              />
              {plans.map((plan) => (
                <PlanCard
                  key={plan.key}
                  plan={plan}
                  interval={interval}
                  status={status}
                  subscribed={subscribed}
                  canChoose={isAdmin && (catalog.simulated || !!catalog.publicKey)}
                  onChoose={() => choose(plan)}
                />
              ))}
              <AppText variant="small" style={[styles.subtle, styles.center]}>
                {t('billing.plans.footnote')}
              </AppText>
            </>
          )}

          {status.charges.length ? (
            <>
              <AppText variant="overline" style={[styles.muted, styles.section]}>
                {t('billing.charges.title')}
              </AppText>
              <Card style={styles.list}>
                {status.charges.map((charge, index) => (
                  <View
                    key={charge.id}
                    style={[styles.chargeRow, index > 0 && styles.chargeDivider]}
                  >
                    <View style={styles.flex}>
                      <AppText weight="semibold">{charge.description}</AppText>
                      <AppText variant="small" style={styles.muted}>
                        {longDate(charge.createdAt, TZ)}
                        {charge.cardLast4 ? ` · •••• ${charge.cardLast4}` : ''}
                      </AppText>
                    </View>
                    <AppText weight="bold">{money(charge.amount)}</AppText>
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          {isAdmin && subscribed ? (
            <Button
              variant="ghost"
              label={t('billing.cancel.open')}
              onPress={() => {
                setError('');
                setCancelOpen(true);
              }}
              style={styles.section}
            />
          ) : null}
        </ScrollView>

        <Modal
          open={!!confirm}
          title={
            confirm
              ? t('billing.change.modalTitle', { plan: localizedPlan(confirm.plan).name })
              : ''
          }
          onClose={() => setConfirm(null)}
        >
          {confirm ? (
            <ChangeSummary
              plan={localizedPlan(confirm.plan)}
              interval={confirm.interval}
              status={status}
              current={current}
            />
          ) : null}
          <ErrorNote message={error} style={styles.gapTop} />
          <Button
            label={busy ? t('billing.change.changing') : t('billing.change.confirm')}
            disabled={busy}
            onPress={() =>
              confirm &&
              run(
                () => api.changePlan({ plan: confirm.plan.key, interval: confirm.interval }),
                t('billing.toast.planChanged')
              )
            }
            style={styles.gapTop}
          />
          <Button
            variant="secondary"
            label={t('billing.change.keepLater')}
            onPress={() => setConfirm(null)}
            style={styles.gapTop}
          />
        </Modal>

        <Modal
          open={cancelOpen}
          title={t('billing.cancel.title')}
          onClose={() => setCancelOpen(false)}
        >
          <AppText style={styles.muted}>
            {t('billing.cancel.body', {
              until: status.paidUntil
                ? t('billing.cancel.until', { date: longDate(status.paidUntil, TZ) })
                : '',
            })}
          </AppText>
          <ErrorNote message={error} style={styles.gapTop} />
          <Button
            variant="danger"
            label={busy ? t('billing.cancel.canceling') : t('billing.cancel.confirm')}
            disabled={busy}
            onPress={() => run(() => api.cancelSubscription(), t('billing.toast.canceled'))}
            style={styles.gapTop}
          />
          <Button
            variant="secondary"
            label={t('billing.cancel.keep')}
            onPress={() => setCancelOpen(false)}
            style={styles.gapTopSm}
          />
        </Modal>
      </SafeAreaView>
    </Screen>
  );
}

function PlanCard({
  plan,
  interval,
  status,
  subscribed,
  canChoose,
  onChoose,
}: {
  plan: Plan;
  interval: BillingInterval;
  status: BillingStatus;
  subscribed: boolean;
  canChoose: boolean;
  onChoose: () => void;
}) {
  const t = useT();
  const isCurrent = subscribed && plan.key === status.nextPlan && interval === status.nextInterval;
  const tooSmall = plan.maxSeats !== null && status.seats.used > plan.maxSeats;
  let label = t('billing.plans.choose');
  if (subscribed)
    label = isUpgrade(status.plan, plan.key)
      ? t('billing.plans.upgrade')
      : t('billing.plans.switchTo');
  const price = plan.prices[interval];
  return (
    <Card style={[styles.card, isCurrent && styles.planCurrent]}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="h3">{plan.name}</AppText>
          <AppText variant="small" style={styles.muted}>
            {plan.tagline}
          </AppText>
        </View>
        {isCurrent ? (
          <Badge label={t('billing.plans.yourPlan')} tone="accent" icon="check" />
        ) : null}
      </View>
      <View style={styles.priceRow}>
        <AppText variant="h1">{money(price)}</AppText>
        <AppText style={styles.muted}>{intervalWord(interval)}</AppText>
      </View>
      {interval === 'year' ? (
        <AppText variant="small" style={styles.accent}>
          {t('billing.plans.equivalent', { amount: money(price / 12) })}
        </AppText>
      ) : null}
      <View style={styles.features}>
        {[seatsLabel(plan.maxSeats), ...plan.features.slice(1)].map((feature) => (
          <View key={feature} style={styles.feature}>
            <Icon name="check" size={16} color={colors.successText} />
            <AppText style={styles.flex}>{feature}</AppText>
          </View>
        ))}
      </View>
      {tooSmall ? (
        <AppText variant="small" style={styles.warning}>
          {t('billing.plans.tooSmall', { used: status.seats.used, max: plan.maxSeats ?? 0 })}
        </AppText>
      ) : null}
      {canChoose && !isCurrent ? (
        <Button
          variant={plan.key === 'optica' ? 'primary' : 'secondary'}
          label={label}
          disabled={tooSmall}
          onPress={onChoose}
        />
      ) : null}
    </Card>
  );
}

function CheckoutSummary({
  plan,
  interval,
  status,
}: {
  plan: Plan;
  interval: BillingInterval;
  status: BillingStatus;
}) {
  const t = useT();
  // Si aún quedan días de prueba (o pagados), el primer cobro es al terminar.
  const until =
    status.status === 'trialing' || status.status === 'canceled'
      ? status.paidUntil && status.paidUntil > status.trialEndsAt
        ? status.paidUntil
        : status.trialEndsAt
      : null;
  const later = until && new Date(until).getTime() > Date.now() + 60_000;
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <AppText weight="semibold" style={styles.flex}>
          {t('billing.checkout.planTitle', {
            plan: localizedPlan(plan).name,
            period: periodWord(t, interval),
          })}
        </AppText>
        <AppText weight="bold">{money(plan.prices[interval])}</AppText>
      </View>
      <AppText variant="small" style={styles.muted}>
        {later
          ? t('billing.checkout.later', {
              date: longDate(until, TZ),
              every: everyWord(t, interval),
            })
          : t('billing.checkout.now', { every: everyWord(t, interval) })}
      </AppText>
    </Card>
  );
}

function ChangeSummary({
  plan,
  interval,
  status,
  current,
}: {
  plan: Plan;
  interval: BillingInterval;
  status: BillingStatus;
  current: Plan;
}) {
  const t = useT();
  const upgradeNow = isUpgrade(status.plan, plan.key) && interval === status.interval;
  const when = status.paidUntil ? longDate(status.paidUntil, TZ) : t('billing.change.nextRenewal');
  return (
    <View style={styles.card}>
      <AppText style={styles.muted}>
        {t('billing.change.line', {
          from: current.name,
          to: plan.name,
          period: periodWord(t, interval),
          price: money(plan.prices[interval]),
          interval: intervalWord(interval),
        })}
      </AppText>
      <AppText>
        {upgradeNow
          ? status.status === 'active'
            ? t('billing.change.upgradeActive', { when, price: money(plan.prices[interval]) })
            : t('billing.change.upgradeTrial', { when })
          : t('billing.change.downgrade', { plan: current.name, when })}
      </AppText>
    </View>
  );
}
