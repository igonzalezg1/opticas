# API del portal público y apartados

Prefijo `/api`. Las rutas `/public/*` no llevan sesión. Las de «Bandeja del personal» piden personal de la óptica. Fechas en ISO 8601 (UTC); muéstralas en la zona de la sucursal (`branch.timezone` en el perfil del personal; el público ve la fecha ya formateada en el aviso). Dinero en pesos con IVA incluido.

Qué se publica: solo ópticas `active` y `published` con al menos una sucursal activa, y de ellas solo productos `active` y `published`. Nunca se expone `cost`, `joinCode` ni datos fiscales. Lo demás responde `404`.

Errores: `400` validación, `401` sesión o token de teléfono no válido, `403` rol, `404`, `409`, `429`. Los que el cliente debe distinguir traen `code`. Las rutas que escriben tienen un límite por IP más estricto (`429` sin `code`).

```ts
interface Page<T> { items: T[]; total: number; page: number; limit: number }

interface PublicBranch {
  id: number; name: string;
  city: string | null; state: string | null;      // código de estado, p. ej. 'JAL'
  street: string | null; neighborhood: string | null; postalCode: string | null;
  phone: string | null; whatsapp: string | null; hours: string | null;
  latitude: number | null; longitude: number | null;
}

interface PublicOptica {
  slug: string; name: string; description: string | null; logoUrl: string | null;
  branches: PublicBranch[];   // solo activas
  productCount: number;       // productos publicados
}

interface PublicOpticaProfile extends PublicOptica {
  phone: string | null; whatsapp: string | null; contactEmail: string | null;
  website: string | null; reservationHours: number;
}

type AvailabilityStatus = 'available' | 'low' | 'out'; // available: más de 2; low: 1 o 2; out: ninguna

interface PublicProduct {
  id: number;
  kind: 'frame' | 'sunglasses' | 'lens' | 'contact_lens' | 'accessory' | 'service';
  name: string; brand: string | null; model: string | null; color: string | null;
  size: string | null; material: string | null; shape: string | null;
  gender: 'women' | 'men' | 'unisex' | 'kids' | null;
  description: string | null;
  price: number;
  images: { id: string; url: string }[];
  reservable: boolean;        // false: no se aparta en línea (servicios y productos sin existencias)
  optica: { slug: string; name: string };
  availability: { branchId: number; branchName: string; status: AvailabilityStatus }[]; // sucursales activas
}
```

## Directorio y catálogo

### GET /public/opticas
Query: `q` (nombre de la óptica o ciudad de una sucursal), `state` (código de estado), `city`, `page`, `limit`. Respuesta `Page<PublicOptica>`, por nombre.

### GET /public/locations
Para los filtros. Respuesta:
```ts
{ state: string; name: string; opticaCount: number; cities: string[] }[]
```

### GET /public/opticas/:slug
`PublicOpticaProfile`.

### GET /public/opticas/:slug/products
Query: `q` (nombre, marca o modelo), `kind`, `brand` (sin distinguir mayúsculas), `gender`, `branchId` (solo lo que hay en esa sucursal), `minPrice`, `maxPrice`, `sort` (`recent` por omisión, `price_asc`, `price_desc`), `page`, `limit`. Respuesta `Page<PublicProduct>`.

### GET /public/opticas/:slug/brands
`string[]`, marcas con productos publicados, ordenadas.

### GET /public/products
Búsqueda en todas las ópticas (portada). Query igual que arriba, sin `branchId` y con `state` y `city` (ópticas con una sucursal activa ahí). Respuesta `Page<PublicProduct>`.

### GET /public/products/:id
`PublicProduct`.

## Verificar teléfono

Para apartar hay que verificar el teléfono con un código por SMS. El token no abre sesión del personal ni sirve para nada más.

### POST /public/phone/request
Body `{ phone: string }` (10 dígitos; acepta `+52` y separadores). Respuesta `200` `{ sent: true; simulated: boolean }`. Con `simulated: true` el código es `000000`. Errores: `400` teléfono inválido; `429 CODE_COOLDOWN` si pidió otro hace menos de 60 s. El código vale 10 minutos.

### POST /public/phone/verify
Body `{ phone: string; code: string /* 6 dígitos */ }`. Respuesta `200` `{ phoneToken: string }`, vale 30 minutos. `400` si el código es incorrecto o venció; al 5.º intento fallido el código se invalida y hay que pedir otro.

## Apartados (público)

```ts
type ReservationStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'expired' | 'fulfilled';

interface PublicReservation {
  code: string;               // folio, p. ej. 'AP-7K2M9Q'
  status: ReservationStatus;  // un apartado vencido ya sale 'expired' aunque el barrido no haya corrido
  quantity: number;
  price: number;              // precio al apartar
  customerName: string;
  note: string | null;
  expiresAt: string;
  confirmedAt: string | null;
  createdAt: string;
  product: { id: number; name: string; brand: string | null; model: string | null; images: { id: string; url: string }[] };
  optica: { slug: string; name: string };
  branch: PublicBranch;
}
```

Solo `pending` y `confirmed` tienen la pieza apartada. `fulfilled` lo marca el módulo de ventas.

### POST /public/reservations
Body:
```ts
{
  phoneToken: string; productId: number; branchId: number;
  name: string;              // 2-120
  email?: string; note?: string; // note máx. 200
  acceptPrivacy: true;       // obligatorio
}
```
Respuesta `201` `PublicReservation` en `pending`, con `expiresAt` = ahora + `reservationHours` de la óptica. Crea o reutiliza al prospecto de la óptica, abre su seguimiento y avisa por WhatsApp con el folio y la fecha límite. Errores: `401 PHONE_TOKEN_INVALID`; `404` producto no publicado, óptica no publicada o sucursal que no es de esa óptica o está inactiva; `400 NOT_RESERVABLE`; `409 OUT_OF_STOCK`; `409 RESERVATION_LIMIT` (el teléfono ya tiene `maxActiveReservations` apartados activos en esa óptica).

### GET /public/reservations?phoneToken=
Apartados de ese teléfono en todas las ópticas, más recientes primero (hasta 100). Respuesta `PublicReservation[]`. `401 PHONE_TOKEN_INVALID`.

### GET /public/reservations/:code?phone=
Estado de un apartado. `phone` completo (10 dígitos); si no coincide, `404`.

### POST /public/reservations/:code/cancel
Body `{ phone: string }`. Libera la pieza y deja el apartado en `cancelled`. Respuesta `200` `PublicReservation`. `404` si el teléfono no coincide; `409 RESERVATION_CLOSED` si ya no estaba activo o ya venció.

### POST /public/leads
Deja sus datos sin apartar. Body:
```ts
{
  opticaSlug: string; branchId?: number; productId?: number;
  name: string; phone: string; email?: string; message?: string; // message máx. 500
  acceptPrivacy: true;
}
```
Respuesta `201` `{ received: true }`. `404` si la óptica, la sucursal o el producto no son públicos; `400` teléfono inválido.

## Bandeja del personal

Lectura: todo el personal. Confirmar, rechazar, alargar y cambiar contactos: dueño y vendedor. Un usuario atado a una sucursal ve solo la suya.

```ts
interface StaffReservation {
  id: number; code: string;
  status: ReservationStatus;     // vencidos ya salen 'expired'
  quantity: number; price: number;
  customerName: string; customerPhone: string; customerEmail: string | null;
  note: string | null;
  expiresAt: string; confirmedAt: string | null; resolvedAt: string | null;
  rejectReason: string | null;
  patientId: number | null;      // el prospecto
  saleId: number | null;
  createdAt: string;
  product: { id: number; name: string; brand: string | null; model: string | null; sku: string | null; images: { id: string; url: string }[] };
  branch: { id: number; name: string };
}
interface StaffReservationDetail extends StaffReservation { whatsappLink: string } // https://wa.me/52...
```

### GET /reservations
Query: `status`, `branchId`, `q` (folio, nombre o teléfono), `page`, `limit`. Más recientes primero. `Page<StaffReservation>`.

### GET /reservations/summary
```ts
{ counts: Record<ReservationStatus, number>; expiringSoon: number } // expiringSoon: activos que vencen en las próximas 12 h
```

### GET /reservations/:id
`StaffReservationDetail`.

### POST /reservations/:id/confirm
`pending` → `confirmed` y avisa al cliente por WhatsApp. Respuesta `200` `StaffReservation`.

### POST /reservations/:id/reject
Body `{ reason: string /* 3-200 */ }`. Libera la pieza, cierra el seguimiento y avisa al cliente. `200` `StaffReservation`.

### POST /reservations/:id/extend
Body `{ hours: number /* 1-720 */ }`. Suma horas a `expiresAt`. `200` `StaffReservation`.

Las tres acciones responden `409 RESERVATION_CLOSED` si el apartado ya no está activo (o ya venció).

### Vencimiento
Cada 5 minutos el API pasa a `expired` los apartados activos vencidos, libera la pieza y deja el seguimiento abierto para que la óptica busque a la persona.

## Contactos

```ts
interface LeadView {
  id: number; status: 'new' | 'contacted' | 'closed';
  name: string; phone: string; email: string | null; message: string | null;
  patientId: number | null;
  branch: { id: number; name: string } | null;
  product: { id: number; name: string } | null;
  createdAt: string;
}
```

### GET /leads
Query `status`, `page`, `limit`. `Page<LeadView>`, más recientes primero.

### PATCH /leads/:id
Body `{ status: 'new' | 'contacted' | 'closed' }`. `LeadView`.
