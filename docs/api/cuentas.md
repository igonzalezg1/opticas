# API de cuentas: registro, sesiones y tipos de usuario

Prefijo `/api`. Hay tres tipos de usuario:

| Rol (`role`) | Quién es | `optica` | Entra por |
| --- | --- | --- | --- |
| `customer` | Cliente final del portal | `null` (sin óptica ni sucursal) | portal (`X-Session: portal`) |
| `owner`, `seller`, `cashier`, `optometrist`, `lab` | Personal de una óptica | su óptica | panel (`X-Session: panel`) y la app móvil (sin encabezado) |
| `admin` | Administrador de la plataforma | `null` | consola (`X-Session: admin`) |

Errores: `{ statusCode, message, code?, ...extras }`. `400` validación, `401` credenciales o sesión no válidas, `403` cuenta bloqueada o cliente equivocado, `409` correo repetido, `429` demasiados intentos.

```ts
type Role = 'customer' | 'owner' | 'seller' | 'cashier' | 'optometrist' | 'lab' | 'admin';

interface PublicUser {
  id: number; name: string; email: string; role: Role;
  phone: string | null;        // 10 dígitos
  branchId: number | null;     // sucursal donde trabaja; null en el dueño (ve todas), clientes y administradores
  optica: { id: number; name: string; slug: string } | null; // null para clientes y administradores
}
```

## Sesiones por cliente web: `X-Session`

Las webs mandan en **cada** petición el encabezado `X-Session` con su nombre; la sesión viaja en una cookie `HttpOnly` y el token no sale en el cuerpo. La app móvil no manda el encabezado y usa `Authorization: Bearer <accessToken>`.

| `X-Session` | Cookie | Quién entra |
| --- | --- | --- |
| `portal` | `nitido_portal_session` | solo clientes |
| `panel` | `nitido_session` | solo personal de óptica |
| `admin` | `nitido_admin_session` | solo el administrador de la plataforma |
| (sin encabezado) | — | solo personal de óptica (app móvil, Bearer) |

Las cookies son de ruta `/api`, `SameSite=Strict`, `Secure` en producción; sin "Recuérdame" son de sesión del navegador. Una cookie solo se acepta si la petición trae el encabezado de su cliente.

### `WRONG_PORTAL`
Al iniciar sesión (`POST /auth/login`, `POST /auth/verify-email` cuando abre sesión, `POST /auth/biometric/login`) y en `GET /auth/me` con encabezado, si el rol no corresponde al cliente: `403`
```ts
{ statusCode: 403; code: 'WRONG_PORTAL'; message: string; portal: 'portal' | 'panel' | 'admin' } // `portal`: a dónde debe entrar
```
Los cuatro casos: cliente en `panel`/`admin`/sin encabezado; personal en `portal`/`admin`; administrador en `portal`/`panel`/sin encabezado. En `login` se revisa después de validar la contraseña (un `401` no revela de qué tipo es la cuenta) y antes de pedir el correo verificado. En `verify-email` el código ya se consumió: el correo queda verificado y la persona debe iniciar sesión en su cliente.

Un token de cliente no sirve en rutas del personal ni al revés: las rutas de cada rol responden `403` al rol equivocado.

## Registro

### POST /auth/register
Límite 5/min. Respuesta `201` `{ email: string; pendingApproval: boolean }`; manda por correo el código de verificación (sin `SMTP_HOST` es `000000`). No inicia sesión. `409` si el correo ya tiene cuenta.

Body común: `mode`, `name` (2-80), `email`, `password` (8-72), `acceptTerms: true`.

- `mode: 'customer'`: además `phone` obligatorio (10 dígitos; acepta `+52`, espacios y guiones; `400` si no es válido). Crea la cuenta con `role: 'customer'`, sin óptica. `pendingApproval` siempre `false`.
- `mode: 'create_optica'`: `opticaName` (2-120), `state?`, `city?`. Abre una óptica y queda como su dueño.
- `mode: 'join_optica'`: `opticaCode` (4-12) y `branchId` (obligatorio). Se une como vendedor **en esa sucursal**; el dueño debe aprobarlo (`pendingApproval: true`). `branchId` debe ser una sucursal activa de esa óptica; si falta o no lo es: `400` «Elige tu sucursal». `404` si el código no existe. Las sucursales se consultan antes con `GET /auth/join-info`. Quien se une no crea sucursales: solo el dueño las crea.

### GET /auth/join-info
Público, límite 20/min. Query `code` (4-12; con o sin guion, en mayúsculas o minúsculas). Para pintar el selector de sucursal del registro con código.
```ts
{ optica: { name: string }; branches: { id: number; name: string; city: string | null; state: string | null }[] } // solo sucursales activas
```
`404` con el mismo mensaje que `POST /auth/register` si el código no existe o la óptica está desactivada.

### POST /auth/verify-email
Límite 10/min. Body `{ email: string; code: string /* 6 dígitos */; remember?: boolean }`. Respuesta `200`:
- Cliente con cliente web correcto: `{ user: PublicUser }` y la cookie de sesión (en la app, `{ accessToken, user }`).
- Personal que espera aprobación: `{ pendingApproval: true }`.

Efecto en la campanita ([`notificaciones.md`](notificaciones.md)): la primera vez que alguien que pidió unirse confirma su correo, el dueño recibe `staff.join_request`; la primera vez que el dueño de una óptica nueva lo confirma, los administradores reciben `optica.new`. Para el WebSocket, `POST /realtime/ticket` ([`tiempo-real.md`](tiempo-real.md)).

Errores: `400` código incorrecto o vencido (al 5.º intento se invalida), `403 ACCOUNT_DISABLED`, `403 WRONG_PORTAL`.

### POST /auth/resend-verification
Body `{ email }`. `204` exista o no la cuenta. Espera de 60 s entre códigos.

### POST /auth/login
Límite 10/min. Body `{ email; password; remember?: boolean }`. Respuesta `200` `{ user: PublicUser }` + cookie (web) o `{ accessToken, user }` (app). Errores: `401` credenciales; `429` tras 10 fallos seguidos (bloqueo de 15 min); `403` con `code`: `WRONG_PORTAL`, `ACCOUNT_DISABLED`, `EMAIL_NOT_VERIFIED` (manda un código nuevo), `PENDING_APPROVAL` (personal sin aprobar).

### POST /auth/forgot-password · POST /auth/reset-password
`forgot-password` body `{ email }` → `204` siempre. `reset-password` body `{ email; code; password }` → `204`; cierra todas las sesiones y también verifica el correo. Igual para clientes y personal.

### POST /auth/logout
`204`. Borra la cookie del cliente que manda `X-Session`; sin encabezado no hace nada (la app olvida su token).

### GET /auth/me
Con sesión. Regresa `PublicUser`. Con `X-Session`, `403 WRONG_PORTAL` si el rol no corresponde.

## Personal y sucursal

Solo el dueño (`owner`) ve y administra toda la óptica. Todos los demás roles pertenecen a **una sola sucursal** (`PublicUser.branchId`) y solo ven y modifican lo de esa sucursal: pacientes, exámenes, ventas, citas, seguimientos, apartados, contactos del portal, laboratorio, caja, facturas, existencias y archivos. Lo que sea de otra sucursal responde `404` (o `400 «No trabajas en esa sucursal»` si piden otra con `branchId`). No administran plan ni cobros (`/billing`), personal (`/optica/staff`), sucursales (alta y edición) ni traspasos entre sucursales (`POST /inventory/transfers`): `403`.

Rutas del dueño (`/optica/staff`, `/branches` para crear y editar):

| Ruta | Regla |
| --- | --- |
| `POST /optica/staff` | `branchId` obligatorio y de una sucursal activa de la óptica salvo que `role` sea `owner`; el dueño siempre queda con `branchId: null` (se ignora el que mande). `400` «Elige la sucursal de esta persona». |
| `PATCH /optica/staff/:id` | A quien no es dueño no se le puede dejar `branchId: null`. Al pasar a `owner` queda en `null`; al quitarle `owner` hay que mandar `branchId`. Cambiar la sucursal o el rol cierra las sesiones de esa persona. |
| `GET /optica/staff` | Cada persona trae su `branchId`; una solicitud pendiente muestra la sucursal que eligió al registrarse. |
| `GET /branches` | El dueño recibe todas; los demás, solo la suya. |
| `GET /staff-options` | El dueño recibe a todo el personal activo y aprobado; los demás, a su sucursal y a los dueños. |

La solicitud de acceso (`staff.join_request` y su correo al dueño) menciona la sucursal elegida.

## Cuenta propia

### PATCH /users/me
Cualquier rol con sesión. Body (todo opcional):
```ts
{
  name?: string;                  // 2-80
  phone?: string | null;          // se normaliza a 10 dígitos; '' o null lo borra; 400 si no es válido
  password?: string;              // 8-72; exige currentPassword
  currentPassword?: string;
}
```
Respuesta `200` `PublicUser`. `400 WRONG_PASSWORD` si `currentPassword` no coincide. Cambiar la contraseña cierra todas las sesiones, la actual incluida: hay que iniciar sesión de nuevo. Un cliente sin teléfono no puede apartar (`PHONE_REQUIRED`).

## Catálogos

### GET /catalogs/postal-codes/:postalCode
Público. Datos de un código postal de México para llenar un domicilio y ubicar el mapa. Sale del
catálogo de GeoNames que viaja dentro del API (`backend/assets/postal-codes-mx.tsv.gz`).
```ts
{
  postalCode: string;       // 5 dígitos
  state: string;            // código del estado, p. ej. 'JAL'
  city: string;             // municipio o alcaldía
  neighborhoods: string[];  // colonias de ese código, en orden alfabético
  latitude: number;         // centro aproximado de la zona
  longitude: number;
}
```
`404` si el código no existe. Las sucursales guardan su punto en `latitude` y `longitude`
(`POST /branches`, `PATCH /branches/:id`).

### Horario de atención de la sucursal

`POST /branches` y `PATCH /branches/:id` aceptan `schedule` (`null` lo quita):
```ts
interface BranchSchedule {
  week: { from: string; to: string }[][]; // 7 días, [0] = lunes; 'HH:MM' locales; hasta 3 tramos por día; sin tramos = cerrado
  closedDates: string[];                  // 'AAAA-MM-DD' en que no se atiende aunque toque
}
```
`400` si faltan días, un tramo cierra antes de abrir, dos tramos se enciman o ningún día abre. Con horario, el API escribe
`hours` (el texto que ve el público) a partir de él y las citas solo caben dentro (ver `clinica.md` y `portal.md`); sin
horario, `hours` es texto libre y la agenda ofrece de 9:00 a 19:00.

## Copia de datos

### `POST /export`
Solo el dueño; funciona aunque la suscripción haya terminado. Máximo 6 por hora.
201 → `{ ticket: string; expiresIn: number }` (segundos; el boleto vive 2 minutos).

### `GET /export/download?ticket=…`
Sin sesión y sin cifrado: lo abre el navegador (en la app, `Linking.openURL`). Responde un ZIP
(`nitido-<slug>-<fecha>.zip`) con un CSV por tabla de la óptica, `archivos/` (recetas y documentos),
`imagenes/` (fotos de productos y logotipo), `firmas/` (firma del aviso de cada paciente, en SVG) y
`LEEME.txt`. No salen contraseñas ni datos de otras ópticas. 403 si el boleto no es válido, venció,
la sesión se cerró o la cuenta ya no es la del dueño.

Para agregar una tabla a la copia: `backend/src/export/export-tables.ts`.


## Eliminar la cuenta

`POST /users/me/delete` con `{ "password": "…" }` (sesión de cualquier tipo, menos el administrador de la plataforma). Responde `{ "closedOptica": boolean }`. Contraseña incorrecta: `400` con `code: "WRONG_PASSWORD"`. Límite: 5 por hora.

| Quién | Qué pasa |
| --- | --- |
| Cliente del portal | La cuenta se borra. Sus apartados quedan con `customer.userId = null` y los datos de contacto que dejó. |
| Personal | La cuenta queda inactiva, sin correo ni teléfono y sin sesiones ni Face ID. El nombre se conserva porque firma exámenes, ventas y consentimientos. |
| Único dueño | Lo anterior y además se cancela la renovación, la óptica queda inactiva con `closedAt` y todo su personal pierde la sesión. Se avisa por correo a los administradores de la plataforma, que borran los datos en 30 días naturales. |

Si hay otro dueño activo, el dueño que se va cuenta como personal y la óptica sigue abierta.
