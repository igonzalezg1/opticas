import { Pressable, StyleSheet, View } from 'react-native';
import { t, tCount } from '../../core/i18n/i18n';
import {
  CommissionsReport,
  InventoryReport,
  LAB_ORDER_STATUSES,
  LabReport,
  ProductsReport,
  ReceivablesReport,
  ReservationsReport,
  SalesGroupBy,
  SalesReport,
} from '../../core/models/money';
import { pesos } from '../../core/utils/mexico';
import { barRatio, formatLocalDate } from '../../core/utils/money';
import { AppText } from '../../shared/components/app-text/app-text';
import { StackedBars } from '../../shared/components/charts/stacked-bars';
import { MoneyChips } from '../../shared/components/money-chips/money-chips';
import { MoneyRow } from '../../shared/components/money-row/money-row';
import { MoneySection } from '../../shared/components/money-section/money-section';
import { colors, radius, themed } from '../../shared/theme';

const GROUPS: SalesGroupBy[] = ['day', 'branch', 'seller', 'method'];

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.kpi}>
      <AppText variant="overline" style={styles.muted}>
        {label}
      </AppText>
      <AppText variant="h2" style={styles.figure}>
        {value}
      </AppText>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <MoneySection>
      <AppText style={styles.muted}>{text}</AppText>
    </MoneySection>
  );
}

function Bar({ ratio }: { ratio: number }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
    </View>
  );
}

interface SalesProps {
  report: SalesReport;
  groupBy: SalesGroupBy;
  onGroupBy: (group: SalesGroupBy) => void;
}

export function SalesView({ report, groupBy, onGroupBy }: SalesProps) {
  const valueOf = (row: SalesReport['breakdown'][number]) =>
    groupBy === 'method' ? row.collected : row.sold;
  const max = Math.max(0, ...report.breakdown.map(valueOf));
  const columns = report.breakdown.map((row) => ({
    label: groupBy === 'day' ? row.key.slice(8) : row.label,
    values: { value: valueOf(row) },
  }));
  const chartTitle =
    groupBy === 'day'
      ? t('reports.sales.chart')
      : groupBy === 'method'
      ? t('reports.sales.chartMethod')
      : t('reports.sales.chartByGroup', { group: t(`reports.sales.${groupBy}`).toLowerCase() });

  return (
    <View style={styles.stack}>
      <View style={styles.kpis}>
        <Kpi label={t('reports.sales.sold')} value={pesos(report.summary.sold)} />
        <Kpi label={t('reports.sales.collected')} value={pesos(report.summary.collected)} />
        <Kpi label={t('reports.sales.sales')} value={report.summary.sales} />
        <Kpi label={t('reports.sales.averageTicket')} value={pesos(report.summary.averageTicket)} />
        <Kpi label={t('reports.sales.discounts')} value={pesos(report.summary.discounts)} />
      </View>
      <AppText variant="small" style={styles.muted}>
        {t('reports.sales.note')}
      </AppText>
      <MoneyChips
        scroll
        accessibilityLabel={t('reports.sales.groupBy')}
        options={GROUPS.map((group) => ({ value: group, label: t(`reports.sales.${group}`) }))}
        value={groupBy}
        onChange={onGroupBy}
      />
      {!report.breakdown.length ? (
        <Empty text={t('reports.empty')} />
      ) : (
        <>
          <MoneySection title={chartTitle}>
            {groupBy === 'day' ? (
              <StackedBars
                parts={[{ key: 'value', color: colors.brand }]}
                columns={columns}
                height={160}
                accessibilityLabel={t('reports.sales.chart')}
              />
            ) : (
              report.breakdown.map((row) => (
                <View key={row.key} style={styles.barRow}>
                  <MoneyRow label={row.label} value={pesos(valueOf(row))} />
                  <Bar ratio={barRatio(valueOf(row), max)} />
                </View>
              ))
            )}
          </MoneySection>
          {report.breakdown.map((row) => (
            <MoneySection key={row.key} title={row.label}>
              <View style={styles.rows}>
                {groupBy !== 'method' ? (
                  <>
                    <MoneyRow label={t('reports.sales.sales')} value={String(row.sales)} />
                    <MoneyRow label={t('reports.sales.sold')} value={pesos(row.sold)} />
                    <MoneyRow label={t('reports.sales.discounts')} value={pesos(row.discounts)} />
                  </>
                ) : null}
                <MoneyRow label={t('reports.sales.collected')} value={pesos(row.collected)} />
                <MoneyRow label={t('reports.sales.payments')} value={String(row.payments)} />
              </View>
            </MoneySection>
          ))}
        </>
      )}
    </View>
  );
}

export function ProductsView({ report }: { report: ProductsReport }) {
  if (!report.items.length) return <Empty text={t('reports.products.empty')} />;
  const max = Math.max(0, ...report.items.map((item) => item.units));
  return (
    <MoneySection>
      {report.items.map((item, index) => (
        <View key={index} style={styles.barRow}>
          <View style={styles.split}>
            <View style={styles.flex}>
              <AppText weight="semibold" numberOfLines={1}>
                {item.description}
              </AppText>
              <AppText variant="small" numberOfLines={1} style={styles.muted}>
                {t(`sales.kinds.${item.kind}`)}
                {item.brand ? ` · ${item.brand}` : ''}
                {item.model ? ` · ${item.model}` : ''}
              </AppText>
            </View>
            <View style={styles.right}>
              <AppText weight="semibold">
                {item.units} {t('reports.products.units').toLowerCase()}
              </AppText>
              <AppText variant="small" style={styles.muted}>
                {pesos(item.amount)}
              </AppText>
            </View>
          </View>
          <Bar ratio={barRatio(item.units, max)} />
        </View>
      ))}
    </MoneySection>
  );
}

export function CommissionsView({
  report,
  isOwner,
}: {
  report: CommissionsReport;
  isOwner: boolean;
}) {
  return (
    <View style={styles.stack}>
      {!isOwner ? (
        <View style={styles.info}>
          <AppText>{t('reports.commissions.ownOnly')}</AppText>
        </View>
      ) : null}
      {!report.items.length ? (
        <Empty text={t('reports.commissions.empty')} />
      ) : (
        <>
          {report.items.map((row) => (
            <MoneySection key={row.seller.id} title={row.seller.name ?? ''}>
              <View style={styles.rows}>
                <MoneyRow label={t('reports.commissions.sales')} value={String(row.sales)} />
                <MoneyRow label={t('reports.commissions.sold')} value={pesos(row.sold)} />
                <MoneyRow label={t('reports.commissions.rate')} value={`${row.commissionRate} %`} />
                <MoneyRow
                  strong
                  label={t('reports.commissions.amount')}
                  value={pesos(row.commission)}
                />
              </View>
            </MoneySection>
          ))}
          <MoneySection title={t('reports.commissions.total')}>
            <View style={styles.rows}>
              <MoneyRow
                label={t('reports.commissions.sales')}
                value={String(report.totals.sales)}
              />
              <MoneyRow label={t('reports.commissions.sold')} value={pesos(report.totals.sold)} />
              <MoneyRow
                strong
                label={t('reports.commissions.amount')}
                value={pesos(report.totals.commission)}
              />
            </View>
          </MoneySection>
        </>
      )}
      <AppText variant="small" style={styles.muted}>
        {t('reports.commissions.note')}
      </AppText>
    </View>
  );
}

export function ReceivablesView({
  report,
  onOpenSale,
}: {
  report: ReceivablesReport;
  onOpenSale: (id: number) => void;
}) {
  return (
    <View style={styles.stack}>
      <View>
        <AppText variant="overline" style={styles.muted}>
          {t('reports.receivables.total')}
        </AppText>
        <AppText variant="h1" style={styles.figure}>
          {pesos(report.totalBalance)}
        </AppText>
        <AppText variant="small" style={styles.muted}>
          {t('reports.receivables.note')}
        </AppText>
      </View>
      {!report.items.length ? (
        <Empty text={t('reports.receivables.empty')} />
      ) : (
        <MoneySection>
          {report.items.map((item) => (
            <Pressable
              key={item.saleId}
              accessibilityRole="button"
              accessibilityLabel={item.folio}
              onPress={() => onOpenSale(item.saleId)}
              style={styles.split}
            >
              <View style={styles.flex}>
                <AppText weight="semibold" style={styles.figure}>
                  {item.folio}
                </AppText>
                <AppText variant="small" numberOfLines={1} style={styles.muted}>
                  {item.patient?.name ?? t('sales.publicSale')} ·{' '}
                  {tCount('reports.receivables.daysValue', item.daysSinceSale)}
                </AppText>
              </View>
              <View style={styles.right}>
                <AppText weight="semibold" style={styles.figure}>
                  {pesos(item.balance)}
                </AppText>
                <AppText variant="small" style={styles.muted}>
                  {pesos(item.paid)} / {pesos(item.total)}
                </AppText>
              </View>
            </Pressable>
          ))}
        </MoneySection>
      )}
    </View>
  );
}

export function LabView({
  report,
  onOpenOrder,
}: {
  report: LabReport;
  onOpenOrder: (id: number) => void;
}) {
  return (
    <View style={styles.stack}>
      <View style={styles.kpis}>
        <Kpi label={t('reports.lab.total')} value={report.total} />
        <Kpi label={t('reports.lab.late')} value={report.lateCount} />
        <Kpi label={t('reports.lab.ready')} value={report.readyCount} />
        <Kpi
          label={t('reports.lab.average')}
          value={
            report.averageDaysToReady === null
              ? t('reports.lab.noAverage')
              : report.averageDaysToReady
          }
        />
      </View>
      <MoneySection title={t('reports.lab.byStatus')}>
        <View style={styles.rows}>
          {LAB_ORDER_STATUSES.map((status) => (
            <MoneyRow
              key={status}
              label={t(`lab.status.${status}`)}
              value={String(report.byStatus[status] ?? 0)}
            />
          ))}
        </View>
      </MoneySection>
      <MoneySection title={t('reports.lab.lateTitle')}>
        {!report.late.length ? (
          <AppText style={styles.muted}>{t('reports.lab.noLate')}</AppText>
        ) : (
          report.late.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={item.folio}
              onPress={() => onOpenOrder(item.id)}
              style={styles.split}
            >
              <View style={styles.flex}>
                <AppText weight="semibold" style={styles.figure}>
                  {item.folio}
                </AppText>
                <AppText variant="small" numberOfLines={1} style={styles.muted}>
                  {item.patient ?? t('lab.detail.noPatient')} · {t(`lab.status.${item.status}`)}
                </AppText>
              </View>
              <View style={styles.right}>
                <AppText weight="semibold" style={styles.danger}>
                  {tCount('reports.lab.daysLate', item.daysLate)}
                </AppText>
                <AppText variant="small" style={styles.muted}>
                  {t('reports.lab.promised', { date: formatLocalDate(item.promisedOn) })}
                </AppText>
              </View>
            </Pressable>
          ))
        )}
      </MoneySection>
    </View>
  );
}

export function ReservationsView({ report }: { report: ReservationsReport }) {
  const entries = [
    ['created', report.created],
    ['confirmed', report.confirmed],
    ['sold', report.sold],
    ['pending', report.pending],
    ['expired', report.expired],
    ['rejected', report.rejected],
    ['cancelled', report.cancelled],
  ] as const;
  return (
    <View style={styles.stack}>
      <View>
        <AppText variant="overline" style={styles.muted}>
          {t('reports.reservations.soldRate')}
        </AppText>
        <AppText variant="h1" style={styles.figure}>
          {t('reports.reservations.soldRateValue', { rate: report.soldRate })}
        </AppText>
        <AppText variant="small" style={styles.muted}>
          {t('reports.reservations.note')}
        </AppText>
      </View>
      <View style={styles.kpis}>
        {entries.map(([key, value]) => (
          <Kpi key={key} label={t(`reports.reservations.${key}`)} value={value} />
        ))}
      </View>
    </View>
  );
}

export function InventoryView({ report }: { report: InventoryReport }) {
  return (
    <View style={styles.stack}>
      <View style={styles.kpis}>
        <Kpi
          label={t('reports.inventory.valueAtPrice')}
          value={pesos(report.totals.valueAtPrice)}
        />
        <Kpi label={t('reports.inventory.valueAtCost')} value={pesos(report.totals.valueAtCost)} />
        <Kpi label={t('reports.inventory.pieces')} value={report.totals.pieces} />
        <Kpi label={t('reports.inventory.reserved')} value={report.totals.reserved} />
      </View>
      {!report.items.length ? (
        <Empty text={t('reports.inventory.empty')} />
      ) : (
        report.items.map((row) => (
          <MoneySection
            key={row.branchId}
            title={row.branch ?? t('reports.inventory.unknownBranch')}
          >
            <View style={styles.rows}>
              <MoneyRow label={t('reports.inventory.pieces')} value={String(row.pieces)} />
              <MoneyRow label={t('reports.inventory.reserved')} value={String(row.reserved)} />
              <MoneyRow
                label={t('reports.inventory.valueAtPrice')}
                value={pesos(row.valueAtPrice)}
              />
              <MoneyRow label={t('reports.inventory.valueAtCost')} value={pesos(row.valueAtCost)} />
            </View>
          </MoneySection>
        ))
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    stack: { gap: 16 },
    rows: { gap: 8 },
    kpis: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 16 },
    kpi: { width: '46%', flexGrow: 1, gap: 2 },
    figure: { fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted },
    danger: { color: colors.dangerText },
    info: { borderRadius: radius.md, backgroundColor: colors.infoSoft, padding: 14 },
    barRow: { gap: 6 },
    track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.sunken },
    fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.brand },
    split: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    flex: { flex: 1, gap: 2 },
    right: { alignItems: 'flex-end' },
  })
);
