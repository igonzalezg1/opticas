# API de la consola del administrador de la plataforma

Prefijo `/api/admin`. Solo `role: 'admin'` (sesión con `X-Session: admin`, ver [`cuentas.md`](cuentas.md)); sin sesión `401`, con otro rol `403`. El administrador se crea al desplegar con `ADMIN_EMAIL` y `ADMIN_PASSWORD` (`npm run db:prepare`).

Listas: `Page<T>` con query `q`, `page` (1+), `limit` (1-100, omisión 20).

```ts
interface Page<T> { items: T[]; total: number; page: number; limit: number }
type PlanKey = 'basico' | 'optica' | 'red';
type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired'; // expired: la prueba o lo pagado ya terminó

interface AdminOptica {
  id: number; name: string; slug: string;
  active: boolean;             // false: su personal no entra y sale del portal
  published: boolean;          // aparece en el portal
  createdAt: string;
  branchCount: number;         // todas sus sucursales
  accountCount: number;        // cuentas de personal activas
  publishedProducts: number;   // productos activos y publicados
  activeReservations: number;  // apartados pending/confirmed vigentes
  plan: PlanKey;               // sin suscripción registrada: 'basico'
  subscriptionStatus: SubscriptionStatus; // sin suscripción registrada: 'trialing'
  ownerName: string | null; ownerEmail: string | null; // su primer dueño
  paid: number;                // total pagado a Nítido por su plan, MXN
  subscription: AdminSubscription;
}

interface AdminSubscription {
  state: SubscriptionStatus;   // el que tendría con el cobro prendido
  plan: PlanKey; interval: 'month' | 'year';
  trialEndsAt: string | null; paidUntil: string | null;
  accessUntil: string | null;  // hasta cuándo puede registrar; null si se renueva sola
  cardLast4: string | null; cardBrand: string | null;
  inConekta: boolean;          // tiene cliente en Conekta
}

interface AdminOpticaRef {     // lo mínimo de una óptica en las listas del resumen
  id: number; name: string; active: boolean; createdAt: string;
  ownerName: string | null; ownerEmail: string | null; paid: number;
  subscription: AdminSubscription;
}

interface AdminCharge {        // un cobro pagado del plan (renovación o ajuste al subir de plan)
  id: number; opticaId: number; opticaName: string; orderId: string;
  amount: number; plan: PlanKey; interval: 'month' | 'year';
  description: string; cardLast4: string | null; createdAt: string;
}

interface AdminAccount {       // personal de una óptica o administrador de la plataforma
  id: number; name: string; email: string; role: Role; phone: string | null;
  active: boolean; approved: boolean; emailVerified: boolean; createdAt: string;
  optica: { id: number; name: string; active: boolean } | null;
}

interface AdminOpticaDetail extends AdminOptica {
  branches: { id: number; name: string; city: string | null; state: string | null; active: boolean }[];
  staff: { id: number; name: string; email: string; role: Role; active: boolean; approved: boolean; emailVerified: boolean }[];
  charges: AdminCharge[];      // sus últimos 50 pagos
}

interface AdminCustomer {
  id: number; name: string; email: string; phone: string | null;
  emailVerified: boolean; active: boolean; createdAt: string;
  reservationCount: number;    // todos sus apartados, de cualquier estado
}
```

## GET /admin/summary
```ts
{
  opticas: { total: number; active: number; published: number };
  staffAccounts: number;       // cuentas de personal activas (con óptica)
  customers: number;           // clientes registrados
  publishedProducts: number;   // activos y publicados, de todas las ópticas
  reservations: { active: number; thisMonth: number }; // vigentes; creados en el mes
  sales: { thisMonthCount: number; thisMonthAmount: number }; // ventas `open` y `paid` del mes, importe con IVA
  business: {                  // el negocio de Nítido: lo que pagan las ópticas por su plan
    billingEnabled: boolean;
    subscriptions: Record<SubscriptionStatus, number>; // ópticas por estado
    mrr: number;               // ingreso mensual recurrente de las activas (el anual entre 12)
    revenue: { month: number; previous: number; total: number };
    months: { month: string; revenue: number; opticas: number }[]; // últimos 12 meses (`YYYY-MM`)
    newOpticas30: number;
    pendingAccounts: number;   // personal sin confirmar correo o sin aprobar
    recentCharges: AdminCharge[];   // 6
    recentOpticas: AdminOpticaRef[]; // 6
    trialsEnding: AdminOpticaRef[];  // pruebas sin tarjeta que terminan en 3 días
    pastDue: AdminOpticaRef[];       // con un cobro rechazado
    mail: { queued: number; failing: number; lastError: string | null }; // cola de correos; failing: ya fallaron al menos una vez
  };
}
```
«Del mes» es el mes calendario en la zona `America/Mexico_City`.

## GET /admin/opticas
Query `q` (nombre o slug), `state` (`SubscriptionStatus` o `inactive`), `page`, `limit`. `Page<AdminOptica>`, las más recientes primero. Nunca trae `joinCode` ni datos fiscales.

## GET /admin/opticas/:id
`AdminOpticaDetail`. `404` si no existe.

## POST /admin/opticas
Alta de una óptica con su primer dueño, que recibe por correo el código para activar su cuenta. Body `{ name: string; adminName: string; adminEmail: string }`. `201` `{ optica, admin, inviteSent }`.

## PATCH /admin/opticas/:id
Body (todo opcional): `{ name?: string; active?: boolean; published?: boolean }`. Respuesta `200` con la óptica. `404` si no existe. Al desactivar, su personal recibe `401` en la siguiente petición, no puede iniciar sesión (`403 ACCOUNT_DISABLED`) y la óptica sale del portal; reactivarla lo revierte. Despublicar solo la quita del portal.

## PATCH /admin/opticas/:id/subscription
Cortesía: mueve el fin de la prueba o el plan de una óptica que no paga. Body `{ trialEndsAt?: string; plan?: PlanKey }` (al menos uno). `200` `AdminOpticaDetail`. `409` si tiene una suscripción activa o con pago pendiente en Conekta: primero se cancela.

## POST /admin/opticas/:id/subscription/cancel
Cancela la renovación en Conekta; conserva el acceso hasta el fin de lo pagado o de la prueba. `200` `AdminOpticaDetail`.

## POST /admin/opticas/:id/subscription/refresh
Vuelve a leer la suscripción en Conekta y la copia. `200` `AdminOpticaDetail`.

## GET /admin/accounts
Cuentas del personal y de la consola (nunca clientes del portal). Query `q` (nombre o correo), `role`, `opticaId`, `status` (`active` | `inactive` | `pending`: falta confirmar el correo o la aprobación), `page`, `limit`. `Page<AdminAccount>`.

## PATCH /admin/accounts/:id
Body (todo opcional) `{ name?: string; active?: boolean; approved?: boolean; emailVerified?: true }`. `200` `AdminAccount`. Al desactivar se cierran sus sesiones. `400` si es la cuenta propia y se desactiva; `404` si es un cliente.

## POST /admin/accounts/:id/password-reset
Le manda el código para poner una contraseña nueva. `200` `{ sent: boolean }`. `400` si la cuenta está desactivada.

## POST /admin/accounts/:id/sign-out
Cierra todas sus sesiones. `204`.

## GET /admin/charges
Query `q` (óptica u orden de Conekta), `opticaId`, `from`, `to` (fechas ISO), `page`, `limit`. `Page<AdminCharge> & { amount: number }` (`amount`: suma de todo lo filtrado).

## GET /admin/customers
Query `q` (nombre, correo o teléfono), `page`, `limit`. `Page<AdminCustomer>`, los más recientes primero.

## PATCH /admin/customers/:id
Body `{ active: boolean }`. `200` `AdminCustomer`. Al desactivar sube `sessionVersion`: sus sesiones abiertas dejan de servir (`401`) y no puede entrar (`403 ACCOUNT_DISABLED`). `404` si el id no es de un cliente.

## GET /admin/billing
```ts
{
  enabled: boolean; changedAt: string | null; changedBy: string | null; // enabled: false = Nítido es gratis para todas las ópticas
  conekta: { privateKey: boolean; publicKey: boolean; simulated: boolean }; // simulated: sin llave privada, las tarjetas las aprueba un Conekta falso
}
```

## PATCH /admin/billing
Body `{ enabled: boolean }`. `200` con el interruptor ya actualizado (`changedBy` es el correo del administrador). Cada instancia del API tarda hasta 10 s en enterarse del cambio.

## POST /admin/billing/sync-plans
Crea en Conekta los planes de Nítido que falten (lo mismo que `npm run plans:sync`); los que ya existen no se tocan. Respuesta: `{ id: string; price: number; created: boolean }[]`. `503` si el servidor no tiene `CONEKTA_PRIVATE_KEY`.
