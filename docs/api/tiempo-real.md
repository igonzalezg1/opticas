# API de tiempo real (WebSocket)

Un solo WebSocket por sesión, en `GET /api/realtime`, para los tres tipos de usuario (cliente del portal, personal de la óptica y administrador). Sirve para enterarse al instante de mensajes, apartados, citas, ventas, existencias y notificaciones; **no reemplaza a las rutas REST**: el estado de verdad sigue siendo lo que regresa el API. Con el evento llega lo mínimo (ids y estado); si hace falta el detalle, la pantalla vuelve a pedirlo.

Mensajes en ambos sentidos: JSON `{ "type": string, "data": object }`.

## Conexión

1. Pedir un boleto con la sesión normal (mismo `X-Session` o `Authorization` que el resto del API):

   `POST /api/realtime/ticket` → `200 { ticket: string; expiresIn: 60 }`

   El boleto es un JWT de **60 segundos y de un solo uso**. No sirve como sesión HTTP (se firma con otra llave) y una sesión tampoco sirve como boleto. `401` sin sesión. Límite de 30 por minuto.

2. Abrir el socket con el boleto: `wss://<dominio>/api/realtime?ticket=<ticket>` (`ws://` en local). Nunca se acepta la cookie ni el token de sesión en el WebSocket.

3. Al validar el boleto el servidor relee al usuario (activo, con permiso de entrar y la misma versión de sesión) y manda `{ "type": "ready", "data": {} }`. Si no, cierra con el código **4401**. Un boleto vencido, ya usado o inválido también termina en 4401: pide uno nuevo y reconecta.

Códigos de cierre propios:

| Código | Significado |
| --- | --- |
| `4401` | Boleto no válido, o la sesión ya no es válida (cuenta desactivada, contraseña cambiada, sesiones cerradas). Pide un boleto nuevo; si `POST /realtime/ticket` responde `401`, manda a iniciar sesión. |
| `4409` | Se pasó del límite de 5 conexiones por usuario: se cierra la más antigua. No reconectes de inmediato ese mismo socket. |

Cualquier otro cierre (1001, 1006, caídas de red, despliegues) se resuelve reconectando.

## Latidos

- El servidor manda un *ping* de WebSocket cada ~30 s. Los navegadores y las librerías comunes contestan el *pong* solos. Quien no contesta entre dos latidos se cierra (hasta ~60 s).
- El cliente puede mandar `{ "type": "ping" }` (máx. 1 KB por mensaje) y recibe `{ "type": "pong", "data": {} }`. Útil en React Native, donde el *ping* de protocolo no siempre se expone, o para medir la conexión.
- Cada ~30 s el servidor también revisa que la cuenta siga válida y cierra con 4401 los sockets de quien se desactivó.

## Reconexión recomendada

1. Al cerrarse el socket (salvo que lo cierre la propia pantalla o el usuario cierre sesión): esperar 1 s, 2 s, 4 s… hasta 30 s, con ±20 % de azar.
2. En cada intento pedir un boleto nuevo. `401` al pedirlo: sesión vencida, detener y mandar al inicio de sesión.
3. Al recibir `ready` después de una reconexión, o un evento `resync`: **volver a pedir** lo que la pantalla muestra (lista abierta, chat con `after`, `GET /notifications/unread-count`). Mientras estuvo desconectado se perdieron eventos; no se reenvían.
4. Con la app en segundo plano o la pestaña oculta mucho tiempo se puede cerrar el socket y reabrirlo al volver.
5. Si el socket no está disponible, las pantallas deben seguir funcionando con consulta periódica (chat con `after`, etc.).

## Quién recibe cada evento

Cada socket pertenece a `user:<id>`; el personal además a su óptica y el administrador a `admin`. El personal con **sucursal fija** (`user.branchId`) solo recibe los eventos de su sucursal y los que no traen sucursal; el dueño y el personal sin sucursal fija reciben todas las de su óptica. Un cliente solo recibe lo suyo; nadie recibe eventos de otra óptica.

Las fechas viajan en ISO 8601 (UTC).

```ts
type Message = { type: string; data: object };
```

## Eventos

### Chat

```ts
// chat.message — al escribir en el chat de un apartado.
// Reciben: el cliente dueño del apartado y el personal de la óptica (según sucursal), incluido quien lo escribió (para sus otras pestañas).
interface ChatMessageEvent {
  reservationId: number;
  code: string;                        // folio AP-XXXXXX
  message: {
    id: number;
    sender: 'customer' | 'optica';
    senderName: string;                // al cliente: el nombre de la óptica en lo que ella escribe; al personal: quien lo escribió
    body: string;                      // 1-1000 caracteres
    readAt: string | null;
    createdAt: string;
  };                                   // igual que regresan GET/POST .../messages
}

// chat.read — cuando una parte lee los mensajes de la otra.
// Recibe: la otra parte (si leyó el cliente, el personal de la sucursal; si leyó el personal, el cliente).
interface ChatReadEvent {
  reservationId: number;
  code: string;
  reader: 'customer' | 'optica';
  upToId: number;                      // mensajes de la otra parte con id <= upToId ya están leídos
}
```

### Apartados y citas

```ts
// reservation.updated — al crear, confirmar, rechazar, alargar, cancelar, vencer o vender un apartado,
// y al agendar, cambiar o cancelar su cita para recoger.
// Reciben: el cliente dueño y el personal de la sucursal del apartado.
interface ReservationUpdatedEvent {
  reservationId: number;
  code: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'expired' | 'fulfilled';
  branchId: number;
}

// appointment.updated — al crear, cambiar, cancelar o cerrar cualquier cita (también las de recoger apartados,
// incluidas las que se cancelan solas al resolverse el apartado).
// Recibe: el personal de esa óptica y sucursal.
interface AppointmentUpdatedEvent {
  appointmentId: number;
  branchId: number;
  startsAt: string;
  status: 'scheduled' | 'confirmed' | 'arrived' | 'done' | 'cancelled' | 'no_show';
}
```

### Contactos, existencias, ventas y laboratorio

Los reciben el personal de la óptica de la sucursal indicada (o de todas si `branchId` es `null`).

```ts
// lead.created — contacto nuevo del portal.
interface LeadCreatedEvent { leadId: number; branchId: number | null }

// stock.updated — cambió lo disponible (existencia − apartadas) de un producto en una sucursal.
interface StockUpdatedEvent { productId: number; branchId: number; available: number }

// sale.updated — al crear, convertir, editar, cobrar, anular un pago, entregar o cancelar una venta.
interface SaleUpdatedEvent {
  saleId: number; folio: string; branchId: number;
  status: 'quote' | 'open' | 'paid' | 'cancelled';
}

// lab.updated — al crear, editar o cambiar de estado una orden de laboratorio (también cuando se cancela por cancelar la venta).
interface LabUpdatedEvent {
  labOrderId: number; folio: string; saleId: number; branchId: number;
  status: 'ordered' | 'in_lab' | 'beveling' | 'ready' | 'delivered' | 'cancelled';
}
```

### Notificaciones

Las recibe solo el usuario destinatario, en todas sus pestañas y dispositivos. Ver [`notificaciones.md`](notificaciones.md).

```ts
// notification.created — llegó una notificación nueva. Si `notification.id` ya está en la lista
// (el chat de un apartado actualiza la que seguía sin leer), reemplázala y súbela al principio.
interface NotificationCreatedEvent { notification: UserNotification }

// notification.count — el total sin leer cambió (llegó una, se leyó una o todas, también desde otro dispositivo).
interface NotificationCountEvent { unread: number }
```

### Control

```ts
// ready — el boleto fue válido; ya se pueden recibir eventos. data: {}
// pong — respuesta a { type: 'ping' }. data: {}
// resync — el servidor perdió un momento la conexión con el bus de eventos y pudo saltarse alguno:
//          vuelve a pedir lo que muestra la pantalla. data: {}
```

## Notas de operación

- Con varias instancias del API, el evento sale por PostgreSQL (`LISTEN`/`NOTIFY`, canal `nitido_realtime`) y llega a los sockets de todas. Se publica **después** de confirmar la transacción que lo originó: nunca se avisa de algo que se revirtió.
- Un evento pesa menos de 8 000 bytes (límite de `NOTIFY`); por eso solo trae ids y datos mínimos.
- El boleto va en la URL: dura 60 s y se usa una vez, pero evita registrarlo en tus propios logs.
- Los archivos privados (`/api/files/:id`) y las imágenes no viajan por aquí.
