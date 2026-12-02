import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { Branch } from '../../core/models/models';
import {
  CommissionsReport,
  InventoryReport,
  LabReport,
  ProductsReport,
  ReceivablesReport,
  ReservationsReport,
  SalesGroupBy,
  SalesReport,
} from '../../core/models/money';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { DayRange, can, isValidRange, rangeFor, todayIn } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { AppText } from '../../shared/components/app-text/app-text';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { MoneyChips } from '../../shared/components/money-chips/money-chips';
import { MoneyRange } from '../../shared/components/money-range/money-range';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';
import {
  CommissionsView,
  InventoryView,
  LabView,
  ProductsView,
  ReceivablesView,
  ReservationsView,
  SalesView,
} from './report-views';

type Section =
  | 'sales'
  | 'products'
  | 'commissions'
  | 'receivables'
  | 'lab'
  | 'reservations'
  | 'inventory';

const OWNER_SECTIONS: Section[] = [
  'sales',
  'products',
  'commissions',
  'receivables',
  'lab',
  'reservations',
  'inventory',
];

const ALL = 0;

/** Reportes del dueño; el vendedor solo ve sus comisiones. */
export function ReportsPage() {
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isOwner = can(user?.role, 'reports');
  const sections: Section[] = isOwner ? OWNER_SECTIONS : ['commissions'];

  const [section, setSection] = useState<Section>(isOwner ? 'sales' : 'commissions');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState(ALL);
  const [range, setRange] = useState<DayRange>(rangeFor('month', todayIn('America/Mexico_City')));
  const [groupBy, setGroupBy] = useState<SalesGroupBy>('day');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [sales, setSales] = useState<SalesReport | null>(null);
  const [products, setProducts] = useState<ProductsReport | null>(null);
  const [commissions, setCommissions] = useState<CommissionsReport | null>(null);
  const [receivables, setReceivables] = useState<ReceivablesReport | null>(null);
  const [lab, setLab] = useState<LabReport | null>(null);
  const [reservations, setReservations] = useState<ReservationsReport | null>(null);
  const [inventory, setInventory] = useState<InventoryReport | null>(null);

  const showBranch = isOwner && user?.branchId == null && branches.length > 1;
  const zone =
    branches.find((branch) => branch.id === (branchId || user?.branchId))?.timezone ??
    branches[0]?.timezone ??
    'America/Mexico_City';
  const today = todayIn(zone);

  useEffect(() => {
    api
      .branches()
      .then((loaded) => {
        const active = loaded.filter((branch) => branch.active);
        setBranches(active);
        const loadedZone =
          active.find((branch) => branch.id === user?.branchId)?.timezone ?? active[0]?.timezone;
        if (loadedZone) setRange(rangeFor('month', todayIn(loadedZone)));
      })
      .catch(() => setBranches([]));
  }, [user?.branchId]);

  useEffect(() => {
    if (section !== 'inventory' && !isValidRange(range)) return;
    let active = true;
    const query = { ...range, ...(branchId ? { branchId } : {}) };
    setLoading(true);
    setError('');
    const request = (() => {
      switch (section) {
        case 'sales':
          return moneyApi.salesReport(query, groupBy).then(setSales);
        case 'products':
          return moneyApi.productsReport(query, 15).then(setProducts);
        case 'commissions':
          return moneyApi.commissionsReport(query).then(setCommissions);
        case 'receivables':
          return moneyApi.receivablesReport(query).then(setReceivables);
        case 'lab':
          return moneyApi.labReport(query).then(setLab);
        case 'reservations':
          return moneyApi.reservationsReport(query).then(setReservations);
        case 'inventory':
          return moneyApi.inventoryReport(branchId || undefined).then(setInventory);
      }
    })();
    request
      .catch((reason: unknown) => {
        if (active) setError(moneyErrorMessage(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, range, branchId, groupBy]);

  const view = () => {
    switch (section) {
      case 'sales':
        return sales ? <SalesView report={sales} groupBy={groupBy} onGroupBy={setGroupBy} /> : null;
      case 'products':
        return products ? <ProductsView report={products} /> : null;
      case 'commissions':
        return commissions ? <CommissionsView report={commissions} isOwner={isOwner} /> : null;
      case 'receivables':
        return receivables ? (
          <ReceivablesView
            report={receivables}
            onOpenSale={(id) => navigation.navigate('Sale', { id })}
          />
        ) : null;
      case 'lab':
        return lab ? (
          <LabView report={lab} onOpenOrder={(id) => navigation.navigate('LabOrder', { id })} />
        ) : null;
      case 'reservations':
        return reservations ? <ReservationsView report={reservations} /> : null;
      case 'inventory':
        return inventory ? <InventoryView report={inventory} /> : null;
    }
  };

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('reports.title')} />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.stack}>
            <AppText style={styles.muted}>{t('reports.lead')}</AppText>
            {section !== 'inventory' ? (
              <MoneyRange range={range} today={today} onChange={setRange} />
            ) : (
              <AppText variant="small" style={styles.muted}>
                {t('reports.inventory.note')}
              </AppText>
            )}
            {showBranch ? (
              <Select
                label={t('reports.branch')}
                value={branchId}
                options={[
                  { value: ALL, label: t('reports.allBranches') },
                  ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
                ]}
                onChange={setBranchId}
              />
            ) : null}
            {sections.length > 1 ? (
              <MoneyChips
                scroll
                options={sections.map((item) => ({
                  value: item,
                  label: t(`reports.sections.${item}`),
                }))}
                value={section}
                onChange={setSection}
              />
            ) : null}
            <ErrorNote message={error} />
            {loading && !error ? (
              <View style={styles.stack}>
                <Skeleton style={styles.skeleton} />
                <Skeleton style={styles.skeleton} />
              </View>
            ) : error ? null : (
              view()
            )}
          </View>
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
    muted: { color: colors.muted },
    skeleton: { height: 140, borderRadius: radius.lg },
  })
);
