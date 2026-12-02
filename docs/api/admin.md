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
}

interface AdminOpticaDetail extends AdminOptica {
  branches: { id: number; name: string; city: string | null; state: string | null; active: boolean }[];
  staff: { id: number; name: string; email: string; role: Role; active: boolean }[];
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
}
```
«Del mes» es el mes calendario en la zona `America/Mexico_City`.

## GET /admin/opticas
Query `q` (nombre o slug), `page`, `limit`. `Page<AdminOptica>`, las más recientes primero. Nunca trae `joinCode` ni datos fiscales.

## GET /admin/opticas/:id
`AdminOpticaDetail`. `404` si no existe.

## POST /admin/opticas
Alta de una óptica con su primer dueño, que recibe por correo el código para activar su cuenta. Body `{ name: string; adminName: string; adminEmail: string }`. `201` `{ optica, admin, inviteSent }`.

## PATCH /admin/opticas/:id
Body (todo opcional): `{ name?: string; active?: boolean; published?: boolean }`. Respuesta `200` con la óptica. `404` si no existe. Al desactivar, su personal recibe `401` en la siguiente petición, no puede iniciar sesión (`403 ACCOUNT_DISABLED`) y la óptica sale del portal; reactivarla lo revierte. Despublicar solo la quita del portal.

## GET /admin/customers
Query `q` (nombre, correo o teléfono), `page`, `limit`. `Page<AdminCustomer>`, los más recientes primero.

## PATCH /admin/customers/:id
Body `{ active: boolean }`. `200` `AdminCustomer`. Al desactivar sube `sessionVersion`: sus sesiones abiertas dejan de servir (`401`) y no puede entrar (`403 ACCOUNT_DISABLED`). `404` si el id no es de un cliente.

## GET /admin/billing
```ts
{ enabled: boolean; changedAt: string | null; changedBy: string | null } // enabled: false = Nítido es gratis para todas las ópticas
```

## PATCH /admin/billing
Body `{ enabled: boolean }`. `200` con el interruptor ya actualizado (`changedBy` es el correo del administrador). Cada instancia del API tarda hasta 10 s en enterarse del cambio.
