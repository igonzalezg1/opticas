import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BillingInterval, Plan } from '../../core/models/models';
import { product } from '../../core/product/product';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import {
  INTERVAL_OPTIONS,
  intervalWord,
  localizedPlans,
  money,
  yearlySaving,
} from '../../core/utils/billing';
import { rememberPlan } from '../../core/utils/pending-plan';
import { Art } from '../../shared/components/art/art';
import { Icon } from '../../shared/components/icon/icon';
import { Segmented } from '../../shared/components/segmented/segmented';

/** Los mismos de `backend/src/billing/plans.ts`, por si el API no responde al abrir la landing. */
const FALLBACK_PLANS: Plan[] = [
  {
    key: 'basico',
    name: 'Básico',
    tagline: 'Para una óptica con su equipo',
    prices: { month: 149, year: 1490 },
    maxSeats: 4,
    features: [
      'Hasta 4 cuentas',
      'Tu óptica y tu catálogo en el portal',
      'Pacientes, exámenes y agenda',
      'Punto de venta, laboratorio e inventario',
      'Caja y reportes',
    ],
  },
  {
    key: 'optica',
    name: 'Óptica',
    tagline: 'Para equipos que crecen',
    prices: { month: 299, year: 2990 },
    maxSeats: 12,
    features: ['Hasta 12 cuentas', 'Todo lo del plan Básico'],
  },
  {
    key: 'red',
    name: 'Cadena',
    tagline: 'Para varias sucursales y equipos grandes',
    prices: { month: 599, year: 5990 },
    maxSeats: null,
    features: ['Cuentas ilimitadas', 'Todo lo del plan Óptica'],
  },
];

@Component({
  selector: 'app-for-opticas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Art, Icon, Segmented],
  templateUrl: './for-opticas.html',
})
export class ForOpticasPage {
  protected readonly auth = inject(Auth);
  protected readonly product = product;

  protected readonly prescription = [
    { eye: 'OD', sphere: '−2.25', cylinder: '−0.75', axis: '180°', add: '+1.50' },
    { eye: 'OI', sphere: '−1.75', cylinder: '−0.50', axis: '175°', add: '+1.50' },
  ];

  protected readonly orderSteps = ['Pedido', 'Laboratorio', 'Biselado', 'Listo', 'Entregado'];
  protected readonly orderStepReached = 2;

  private readonly catalog = signal(FALLBACK_PLANS);
  protected readonly plans = computed(() => localizedPlans(this.catalog()));
  protected readonly billingEnabled = signal(true);
  protected readonly trialDays = signal(7);
  protected readonly interval = signal<BillingInterval | null>('month');
  protected readonly chosenInterval = computed<BillingInterval>(() => this.interval() ?? 'month');
  protected readonly intervals = INTERVAL_OPTIONS;
  protected readonly money = money;
  protected readonly intervalWord = intervalWord;
  protected readonly yearlySaving = yearlySaving;

  constructor() {
    inject(Api)
      .plans()
      .then((catalog) => {
        if (catalog.plans.length) this.catalog.set(catalog.plans);
        this.trialDays.set(catalog.trialDays);
        this.billingEnabled.set(catalog.billingEnabled);
      })
      .catch(() => undefined);
  }

  protected pick(plan: Plan): void {
    rememberPlan({ plan: plan.key, interval: this.chosenInterval() });
  }
}
