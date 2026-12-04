# API de notificaciones (la campanita)

Notificaciones dentro de la aplicación para los tres tipos de usuario: cliente del portal, personal de la óptica y administrador. Una fila por destinatario. No confundir con los correos al paciente (bitácora `messages`): esos salen del sistema hacia afuera; estas viven en la cuenta y llegan también en vivo por [`tiempo-real.md`](tiempo-real.md).

Prefijo `/api`. Piden sesión de cualquier tipo (mismo `X-Session` o `Authorization` que el resto). Cada usuario solo ve y marca las propias; el id de otra persona responde `404`.

```ts
interface UserNotification {
  id: number;
  type: string;                        // ver la tabla de tipos
  title: string;                       // corto, con el dato útil
  body: string;                        // hasta 500 caracteres
  refType: 'reservation' | 'appointment' | 'lead' | 'sale' | 'lab_order' | 'product' | 'optica' | 'staff' | null;
  refId: number | null;                // id del registro al que lleva
  data: Record<string, unknown> | null; // datos extra, p. ej. { code, branchId }
  readAt: string | null;
  createdAt: string;                   // ISO 8601 (UTC)
}
type Page<T> = { items: T[]; total: number; page: number; limit: number };
```

## Rutas

### `GET /notifications`
Query: `page` (>=1), `limit` (1-100, 20 por omisión), `unread?: boolean` (solo sin leer). Más recientes primero. Respuesta `Page<UserNotification>`.

### `GET /notifications/unread-count`
`200 { unread: number }`.

### `POST /notifications/:id/read`
Marca una como leída (si ya lo estaba no cambia nada). `200 { id: number; readAt: string; unread: number }`. `404` si no es tuya.

### `POST /notifications/read-all`
Marca todas como leídas. `200 { unread: 0 }`.

Cada cambio del total (nueva, leída, todas leídas, o abrir el chat de un apartado) se manda por tiempo real como `notification.count` al propio usuario, para sincronizar sus otras pestañas y dispositivos.

## Reglas

- **Nunca al autor:** quien hace la acción no recibe la notificación de su propia acción.
- **Sucursal:** el personal con sucursal fija solo recibe lo de su sucursal; el dueño y el personal sin sucursal fija, todo lo de su óptica.
- **Una sola sin leer por chat y por stock:** los mensajes de un apartado (`reservation.message`) y el stock bajo (`stock.low`) actualizan la notificación que siga sin leer en vez de crear otra (cambian `title`, `body`, `data` y `createdAt`, y llega `notification.created` con el mismo `id`). Cuando la persona la lee, la siguiente crea una nueva.
- **Abrir el chat** de un apartado (`GET .../messages`, del cliente o del personal) marca como leída la notificación `reservation.message` de ese apartado para ese usuario.
- **Limpieza:** las leídas de más de 90 días se borran en la tarea periódica (cada 5 minutos corre también el aviso de vencimiento).

## Tipos

`refType`/`refId` dicen a qué registro lleva; `data` trae lo necesario para armar la ruta. Pantalla = a dónde debe llevar al tocarla.

### Personal de la óptica

| `type` | Quién la recibe | Cuándo | `refType` / `refId` | `data` | Pantalla |
| --- | --- | --- | --- | --- | --- |
| `reservation.new` | Dueño y vendedores (sucursal del apartado) | El portal creó un apartado | `reservation` / id del apartado | `{ code, branchId }` | Detalle del apartado |
| `reservation.message` | Dueño y vendedores (sucursal) | Mensaje nuevo del cliente en el chat; una sin leer por apartado | `reservation` / id | `{ code, branchId }` | Chat del apartado |
| `reservation.cancelled` | Dueño y vendedores (sucursal) | El cliente canceló su apartado | `reservation` / id | `{ code, branchId }` | Detalle del apartado |
| `reservation.expired` | Dueño y vendedores (sucursal) | Un apartado venció sin recogerse | `reservation` / id | `{ code, branchId }` | Detalle del apartado |
| `appointment.scheduled` | Dueño y vendedores (sucursal) | El cliente agendó su cita para recoger | `appointment` / id de la cita | `{ code, branchId, reservationId }` | Agenda (la cita) o detalle del apartado |
| `appointment.rescheduled` | Dueño y vendedores (sucursal) | El cliente cambió su cita | `appointment` / id | `{ code, branchId, reservationId }` | Agenda (la cita) o detalle del apartado |
| `appointment.cancelled` | Dueño y vendedores (sucursal) | El cliente canceló su cita | `appointment` / id | `{ code, branchId, reservationId }` | Detalle del apartado (`reservationId`) |
| `lead.new` | Dueño y vendedores (sucursal del contacto; todas si no eligió) | Contacto nuevo del portal | `lead` / id | `{ branchId }` | Contactos |
| `stock.low` | Dueño y vendedores (sucursal), sin quien movió la existencia | Lo disponible bajó a su mínimo; una sin leer por producto y sucursal | `product` / id del producto | `{ branchId, available, minQuantity }` | Producto / existencias de esa sucursal |
| `lab.new` | Rol laboratorio y dueño (sucursal), sin el autor | Orden de laboratorio nueva | `lab_order` / id | `{ branchId, saleId }` | Detalle de la orden |
| `lab.ready` | Dueño y vendedores (sucursal), sin el autor | La orden pasó a `ready` | `lab_order` / id | `{ branchId, saleId }` | Detalle de la orden |
| `staff.join_request` | Solo el dueño | Alguien confirmó su correo tras pedir unirse con el código de la óptica (el texto dice a qué sucursal pidió entrar) | `staff` / id del usuario pendiente | — | Equipo: solicitudes pendientes |

### Cliente del portal

Todas llevan `refType: 'reservation'` y `refId` = id del apartado; las pantallas del cliente usan el folio, que va en `data.code`.

| `type` | Cuándo | `data` | Pantalla |
| --- | --- | --- | --- |
| `reservation.confirmed` | La óptica confirmó su apartado | `{ code, branchId }` | Detalle del apartado |
| `reservation.rejected` | La óptica lo rechazó; el motivo va en `body` | `{ code, branchId }` | Detalle del apartado |
| `reservation.extended` | La óptica alargó el plazo; la nueva fecha va en `body` | `{ code, branchId }` | Detalle del apartado |
| `reservation.expiring` | Le quedan menos de 12 h para que venza; una sola vez por apartado (solo si el apartado dura más de 12 h) | `{ code, branchId }` | Detalle del apartado (agendar la cita) |
| `reservation.expired` | El apartado venció y la pieza se liberó | `{ code, branchId }` | Detalle del apartado |
| `reservation.message` | Mensaje nuevo de la óptica; una sin leer por apartado | `{ code, branchId }` | Chat del apartado |
| `appointment.reminder` | Sale el recordatorio de su cita para recoger (en las 24 h previas) | `{ code, appointmentId }` | Detalle del apartado |

### Administrador de la plataforma

| `type` | Cuándo | `refType` / `refId` | Pantalla |
| --- | --- | --- | --- |
| `optica.new` | Una óptica nueva se registró y su dueño confirmó el correo | `optica` / id de la óptica | Detalle de la óptica en la consola |
| `optica.subscribed` | Una óptica contrató un plan con tarjeta | `optica` / id de la óptica | Detalle de la óptica en la consola |

## Correo

Por ahora ningún aviso sale por WhatsApp ni SMS: todo lo que el sistema manda solo va por correo (cola `mail_jobs`; sin `SMTP_HOST` se escribe en el log). Los enlaces `wa.me` que regresa el API son para que el personal escriba desde su propio WhatsApp.

**Notificaciones que también llegan por correo** (`mail: true` en `InboxService.notify`), al correo verificado del destinatario. Las que se agrupan (`reservation.message`) mandan correo solo al crearse: mientras siga sin leer, los mensajes siguientes no mandan otro.

| Destinatario | Tipos |
| --- | --- |
| Personal | `reservation.new`, `reservation.message`, `reservation.cancelled`, `appointment.scheduled`, `appointment.rescheduled`, `appointment.cancelled`, `lead.new` |
| Cliente del portal | `reservation.confirmed`, `reservation.rejected`, `reservation.extended`, `reservation.expiring`, `reservation.message` |
| Administrador | `optica.new`, `optica.subscribed` |

Solo en la campanita, sin correo: `reservation.expired`, `stock.low`, `lab.new`, `lab.ready` y `appointment.reminder` (el recordatorio ya sale como correo al paciente). `staff.join_request` tiene su propio correo al dueño.

**Correos al paciente o cliente sin notificación** (`NotificationsService.email`; quedan en la bitácora `messages` con `channel: 'email'`). Solo salen si la persona tiene correo registrado.

| Cuándo | A quién |
| --- | --- |
| Se crea un apartado | Quien apartó: folio y fecha límite |
| El cliente agenda o cambia su cita para recoger | Quien apartó |
| El personal agenda, cambia de horario o cancela una cita | Paciente de la cita |
| Recordatorio de cita (automático en las 24 h previas, o manual) | Paciente de la cita |
| La orden de laboratorio pasa a `ready` | Paciente de la venta |

## En vivo

Al crearse llega `notification.created` con la notificación completa y `notification.count` con el total sin leer del usuario; al leer, solo `notification.count`. Ver [`tiempo-real.md`](tiempo-real.md). La campanita debe cargar `GET /notifications/unread-count` al abrir y después apoyarse en los eventos; al reconectar el socket o recibir `resync`, volver a pedirlo.
