# API del portal público y apartados

Prefijo `/api`. Las rutas `/public/*` no llevan sesión. Las de `/portal/*` piden la sesión de un cliente (ver [`cuentas.md`](cuentas.md): registro, `X-Session: portal` y `WRONG_PORTAL`). Las de «Bandeja del personal» piden personal de la óptica. Fechas en ISO 8601 (UTC); muéstralas en la zona de la sucursal (`branch.timezone` en el perfil del personal; el público ve la fecha ya formateada en el aviso). Dinero en pesos con IVA incluido.

Qué se publica: solo ópticas `active` y `published` con al menos una sucursal activa, y de ellas solo productos `active` y `published`. Nunca se expone `cost`, `quantity`, `reserved`, `joinCode` ni datos fiscales. Lo demás responde `404`.

Notificaciones de la campanita y eventos en vivo que generan los apartados, el chat, las citas y los contactos: [`notificaciones.md`](notificaciones.md) y [`tiempo-real.md`](tiempo-real.md). Cambios de estado (crear, confirmar, rechazar, alargar, cancelar, vencer, vender, agendar o cambiar la cita) publican `reservation.updated`; las citas, `appointment.updated`; un contacto nuevo, `lead.created`.

Errores: `400` validación, `401` sin sesión o sesión vencida, `403` rol (un cliente en rutas del personal y al revés), `404`, `409`, `429`. Los que el cliente debe distinguir traen `code`. Las rutas que escriben tienen un límite por IP más estricto (`429` sin `code`).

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
  tryOn: ProductTryOn;        // probador virtual, ver inventario.md; `ready` = se puede probar
  reservable: boolean;        // false: no se aparta en línea (servicios y productos sin existencias)
  optica: { slug: string; name: string };
  availability: {                // sucursales activas
    branchId: number; branchName: string;
    status: AvailabilityStatus;
    available: number | null;    // piezas libres (existencia − apartadas, nunca negativo); null si no lleva existencias
  }[];
  totalAvailable: number | null; // suma de `available`; null si no lleva existencias
}
```

## Directorio y catálogo

Solo salen las ópticas activas, publicadas, con al menos una sucursal activa y con prueba o plan vigente. Con el cobro prendido, la óptica cuya prueba o plan terminó desaparece de todas las rutas `/public/*` (`404` en su perfil y sus productos) y no se le puede apartar ni dejar contacto; vuelve a salir en cuanto contrata. Los apartados que ya tenía siguen visibles para sus clientes.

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
Query: `q` (nombre, marca o modelo), `kind`, `brand` (sin distinguir mayúsculas), `gender`, `branchId` (solo lo que hay en esa sucursal), `minPrice`, `maxPrice`, `tryOn` (`true`: solo lo que tiene probador virtual), `sort` (`recent` por omisión, `price_asc`, `price_desc`), `page`, `limit`. Respuesta `Page<PublicProduct>`.

### GET /public/opticas/:slug/brands
`string[]`, marcas con productos publicados, ordenadas.

### GET /public/products
Búsqueda en todas las ópticas (portada). Query igual que arriba, sin `branchId` y con `state` y `city` (ópticas con una sucursal activa ahí). Respuesta `Page<PublicProduct>`.

### GET /public/products/:id
`PublicProduct`.

## Apartados (cliente con cuenta)

Todas las rutas de esta sección son `/portal/*` y piden sesión de cliente (`role: 'customer'`): sin sesión `401`; con sesión de personal o de administrador `403`. El apartado queda ligado a la cuenta; `customerName`, `customerPhone` y `customerEmail` se copian de la cuenta al apartar. Lo que no es de la cuenta responde `404`.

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
  branch: PublicBranch & { timezone: string };  // IANA, p. ej. 'America/Mexico_City': úsala para mostrar horas
  unreadMessages: number;     // mensajes de la óptica que no ha leído
  lastMessage: { sender: 'customer' | 'optica'; body: string /* máx. 120 caracteres */; createdAt: string } | null;
  appointment: PickupAppointment | null; // la cita activa (`scheduled` o `confirmed`) para recogerlo
}

interface PickupAppointment { id: number; startsAt: string; endsAt: string; status: AppointmentStatus } // AppointmentStatus: ver clinica.md
```

Solo `pending` y `confirmed` tienen la pieza apartada. `fulfilled` lo marca el módulo de ventas.

### POST /portal/reservations
Body:
```ts
{
  productId: number; branchId: number;
  note?: string;             // máx. 200
  acceptPrivacy: true;       // obligatorio
}
```
Respuesta `201` `PublicReservation` en `pending`, con `expiresAt` = ahora + `reservationHours` de la óptica. Crea o reutiliza al prospecto de la óptica (con el teléfono y el correo de la cuenta), abre su seguimiento y le manda un correo con el folio y la fecha límite. Errores: `400 PHONE_REQUIRED` (la cuenta no tiene teléfono: `PATCH /users/me`); `404` producto no publicado, óptica no publicada o sucursal que no es de esa óptica o está inactiva; `400 NOT_RESERVABLE`; `409 OUT_OF_STOCK`; `409 RESERVATION_LIMIT` (la cuenta ya tiene `maxActiveReservations` apartados activos en esa óptica; el límite es por cuenta, no por teléfono).

### GET /portal/reservations
Apartados de la cuenta en todas las ópticas, más recientes primero (hasta 100). Respuesta `PublicReservation[]`.

### GET /portal/reservations/:code
`PublicReservation`. `404` si no es de la cuenta.

### POST /portal/reservations/:code/cancel
Libera la pieza, cancela su cita activa y deja el apartado en `cancelled`. Respuesta `200` `PublicReservation`. `409 RESERVATION_CLOSED` si ya no estaba activo o ya venció.

## Chat del apartado

Entre quien apartó y la óptica. En vivo llega por WebSocket (`chat.message` y `chat.read`, ver [`tiempo-real.md`](tiempo-real.md)); sin socket, la web lo consulta cada pocos segundos con `after`. Se puede **leer siempre**; se puede **escribir** mientras el apartado esté activo y hasta 7 días después de resuelto (rechazo, cancelación, vencimiento o venta); después `409 CHAT_CLOSED`. Un apartado activo cuyo vencimiento ya pasó cuenta como resuelto desde `expiresAt`.

```ts
interface ChatMessage {
  id: number;
  sender: 'customer' | 'optica';
  senderName: string;         // al cliente: el nombre de la óptica en lo que ella escribe; al personal: el nombre de quien escribió
  body: string;               // 1-1000, sin espacios en los extremos
  readAt: string | null;      // cuándo lo leyó la otra parte
  createdAt: string;
}
```

### GET /portal/reservations/:code/messages
Query `after?: number` (id): solo los mensajes con id mayor, en orden ascendente (máx. 200). Sin `after`, los últimos 200 en orden ascendente. Marca como leídos los de la óptica que regresa, publica `chat.read` a la óptica y marca como leída la notificación `reservation.message` de ese apartado. Un mensaje propio ya entregado no vuelve a salir con `after`: su `readAt` se refresca al leer sin `after`. Respuesta `ChatMessage[]`.

### POST /portal/reservations/:code/messages
Body `{ body: string }`. Límite de 30 por minuto. `201` `ChatMessage`. Si el seguimiento `reservation` del apartado ya se había cerrado y el apartado sigue activo, se vuelve a abrir. Errores: `400` cuerpo vacío o de más de 1000 caracteres; `409 CHAT_CLOSED`.

## Cita para recoger lo apartado

El cliente agenda desde su apartado activo, en la sucursal del apartado y sin optometrista. Dura 30 minutos, es de tipo `pickup` y aparece en la agenda del personal (`GET /appointments`, con `reservationId`) y en el detalle del apartado. **Una sola cita activa por apartado**: si ya tiene una (`scheduled` o `confirmed`), agendar de nuevo la reagenda en el mismo registro y reinicia su recordatorio. Los recordatorios automáticos de citas aplican igual.

Si el apartado se rechaza, se cancela o vence, su cita activa se cancela; si se convierte en venta, la cita queda `done`.

### GET /portal/reservations/:code/availability?date=YYYY-MM-DD
Horarios libres de la sucursal ese día (cada 30 minutos dentro de su horario de atención o, si no lo tiene, de 9:00 a 19:00; sin los pasados ni los ocupados). `closed` es `true` si ese día no atiende. Solo fechas desde hoy hasta el día de vencimiento del apartado, en la zona de la sucursal, y solo horarios antes de `expiresAt`; fuera de eso (o con el apartado cerrado) `slots` va vacío.
```ts
{ branchId: number; timezone: string; date: string; durationMinutes: 30; closed: boolean;
  slots: { startsAt: string; time: string /* 'HH:mm' local */ }[] }
```
`400` si `date` no es `YYYY-MM-DD`.

### POST /portal/reservations/:code/appointment
Body `{ startsAt: string /* ISO 8601, uno de los horarios de availability */ }`. Respuesta `201` `PickupAppointment` (tanto al crear como al reagendar). Errores: `400 PAST_DATE`; `400 INVALID_SLOT` (no es un horario de la rejilla ni del horario de la sucursal); `400 AFTER_EXPIRATION` (después de que vence el apartado); `409 SLOT_TAKEN`; `409 RESERVATION_CLOSED`.

### DELETE /portal/reservations/:code/appointment
Cancela la cita activa. `204`. `404` si no tiene una.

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

Los contactos (`/leads`) también se limitan a la sucursal del usuario; un contacto que no eligió sucursal se guarda en la primera sucursal activa de la óptica. Lectura (incluido el chat): todo el personal. Confirmar, rechazar, alargar, escribir en el chat y cambiar contactos: dueño y vendedor. Un usuario atado a una sucursal ve solo la suya.

```ts
interface StaffReservation {
  id: number; code: string;
  status: ReservationStatus;     // vencidos ya salen 'expired'
  quantity: number; price: number;
  customerName: string; customerPhone: string; customerEmail: string | null;
  customer: { userId: number | null; name: string; phone: string; email: string | null }; // userId null si la cuenta se borró
  unreadMessages: number;        // mensajes del cliente que la óptica no ha leído
  lastMessage: { sender: 'customer' | 'optica'; body: string; createdAt: string } | null;
  appointment: PickupAppointment | null; // cita activa para recogerlo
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
{
  counts: Record<ReservationStatus, number>;
  expiringSoon: number;      // activos que vencen en las próximas 12 h
  unreadMessages: number;    // mensajes del cliente sin leer, en todos los apartados que ve quien pregunta
}
```

### GET /reservations/:id
`StaffReservationDetail`.

### GET /reservations/:id/messages
Todo el personal (respeta su sucursal). Query `after?: number`, igual que en el portal. Marca como leídos los mensajes del cliente que regresa. `ChatMessage[]` (`senderName` es el nombre de quien escribió).

### POST /reservations/:id/messages
Dueño y vendedor. Body `{ body: string }` (1-1000). Límite de 30 por minuto. `201` `ChatMessage`. El cliente recibe la notificación en su cuenta y un correo; mientras no la lea, los mensajes siguientes no mandan otro correo. `409 CHAT_CLOSED`. El apartado de otra óptica o sucursal responde `404`.

### POST /reservations/:id/confirm
`pending` → `confirmed` y avisa al cliente en su cuenta y por correo. Respuesta `200` `StaffReservation`.

### POST /reservations/:id/reject
Body `{ reason: string /* 3-200 */ }`. Libera la pieza, cierra el seguimiento y avisa al cliente. `200` `StaffReservation`.

### POST /reservations/:id/extend
Body `{ hours: number /* 1-720 */ }`. Suma horas a `expiresAt`. `200` `StaffReservation`.

Confirmar, rechazar y alargar responden `409 RESERVATION_CLOSED` si el apartado ya no está activo (o ya venció).

### Vencimiento
Cada 5 minutos el API pasa a `expired` los apartados activos vencidos, libera la pieza, cancela su cita para recoger y deja el seguimiento abierto para que la óptica busque a la persona. Avisa a quien apartó (`reservation.expired`) y a la óptica, y publica `reservation.updated` / `appointment.updated`.

En la misma tarea, cuando a un apartado activo le quedan menos de 12 h, avisa **una sola vez** a quien apartó (`reservation.expiring`; solo si el apartado dura más de 12 h). La tarea es segura con dos instancias del API a la vez.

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
