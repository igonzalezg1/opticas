# Nítido

Sistema SaaS para ópticas (pacientes, examen de la vista, punto de venta, órdenes de laboratorio,
inventario, seguimiento de clientes, caja y facturación). La meta es ser el más completo del
mercado. Un producto de Zelunko: misma forma de trabajo, sistema de diseño y despliegue que
MyColumn, Inkify y RentaFácil. Queda en `https://nitido.zelunko.com`.

## Las dos caras del producto

- **Portal público (la gente):** un catálogo tipo ecommerce. La gente entra a buscar su óptica, ve
  los modelos y el stock que cada una tiene, aparta y deja sus datos de contacto. Por ahora no hay
  cobro en línea: la venta, el cobro y la entrega los hace la óptica. Es la raíz pública del sitio.
- **Sistema operativo (dueños y personal de la óptica):** pacientes, examen, agenda, punto de
  venta, laboratorio, inventario, seguimiento, caja, facturación, sucursales y reportes.

Las dos comparten datos: lo que se publica en el portal sale del inventario de la óptica (no se
captura dos veces) y un pedido en línea cae en el mismo punto de venta y órdenes de laboratorio.

El detalle (módulos, flujo del apartado y lo que hay que cuidar) está en
[`docs/producto.md`](docs/producto.md): léelo antes de diseñar cualquier módulo.

## Reglas que aplican a todo el proyecto

### 1. La web y la app van de la mano

Ninguna función se da por terminada si solo existe en `frontend/` o solo en `mobile/`.

- Cada pantalla de la web tiene su par en la app, con los mismos textos, los mismos datos y las
  mismas llamadas al API: `frontend/src/app/<área>/<pantalla>/` corresponde a
  `mobile/src/app/pages/<pantalla>/`.
- Lo que no tiene interfaz (`core/product`, `core/models`, `core/utils`) es copia idéntica en los
  dos lados: si cambias uno, cambia el otro en el mismo cambio. `npm run check:parity` lo verifica
  y corre dentro de `npm test`; al agregar un archivo compartido, agrégalo a ese script.
- Los tokens de color son los mismos valores en `frontend/src/styles.css` y
  `mobile/src/app/shared/theme/colors.ts`.
- El API es uno solo para los dos; nada de rutas pensadas solo para la web o solo para la app.

### 2. Alcance nacional (todo México)

Nada se diseña para una sola ciudad, estado u óptica.

- Idioma es-MX, moneda MXN, IVA, y facturación CFDI 4.0 con catálogos del SAT (RFC, régimen
  fiscal, uso de CFDI, código postal).
- Domicilios con los 32 estados y código postal. Fechas guardadas en UTC y mostradas en la zona
  horaria de cada sucursal (México tiene cuatro); nunca asumir `America/Mexico_City`.
- Multiempresa y multisucursal desde el modelo de datos: toda tabla de negocio pertenece a una
  óptica (cuenta) y, cuando aplica, a una sucursal.
- Los datos de graduación y salud visual son datos personales sensibles (LFPDPPP): aviso de
  privacidad, consentimiento y acceso por rol.
- Teléfonos en formato de México (+52, 10 dígitos); WhatsApp es el canal principal con el paciente.

### 3. Sistema de diseño

Es el de Zelunko (`~/Desktop/mobile-dev/propios/Zelunko/docs/sistema-de-diseno.md`); de Nítido
solo son propios los colores (violeta `#33207A` / `#1A1040` y acento ámbar `#FFC233`) y el logo.
Voz directa, sin emojis, sin cifras inventadas.

## Cómo está armado

- Tres tipos de usuario con sesión propia (`X-Session`): cliente del portal (`portal`), personal
  de óptica (`panel`, y la app sin encabezado) y administrador de la plataforma (`admin`). En la
  web: `CustomerAuth`, `Auth` y `AdminAuth`; las llamadas salen con `ApiClient.withSession(...)`.
- El público necesita cuenta con correo verificado para apartar; cada apartado tiene su chat y
  su cita para recoger.
- Tiempo real por WebSocket (`/api/realtime`, con boleto de un solo uso). Las dos instancias del
  API se avisan por `LISTEN`/`NOTIFY` de PostgreSQL y los eventos salen después del commit. En la
  web: `Realtime` y `liveRefresh`; en la app: `useRealtime` y `useLiveRefresh`. Una pantalla nueva
  con datos que cambian se suscribe a su evento en vez de consultar cada cierto tiempo.
- Campanita: `InboxService.notify` en el API crea la notificación y la publica; al agregar un
  aviso nuevo, documenta su tipo y destino en `docs/api/notificaciones.md`.
- Una receta capturada a mano en una venta exige el archivo de la receta firmada
  (`/api/files`, privado: solo el personal de esa óptica).
- Probador virtual: la óptica sube una foto de frente y una de perfil del armazón
  (`POST /media/try-on`, que las valida y les quita el fondo) y el portal las dibuja sobre la cara
  con la cámara (`shared/components/try-on`, MediaPipe + three.js, todo en el dispositivo). La app
  abre ese mismo probador en un WebView (`/probador`); no hay una versión nativa.
- `backend/src/core` es global: repositorios de todas las entidades y los servicios transversales.
  Las existencias solo se tocan con `StockService`, dentro de una transacción.
- Cada área tiene su servicio del API y sus modelos con el mismo nombre en la web y en la app:
  `core/services/{api,catalog-api,portal-api,clinic-api,money-api}.ts` (solo web: `admin-api.ts`) y `core/models/*.ts`.
- En la web, la barra de direcciones lleva sellados los ids de ruta y los query params
  (`SealedUrlSerializer` sobre `core/utils/url-seal.ts`); las pantallas siguen leyendo los valores
  reales. Un id numérico a la vista cae en no encontrado, así que una dirección armada como texto
  (para `navigateByUrl` o para abrir la web desde la app) pasa por `sealUrl`. Es solo para no
  exponerlos: los permisos los decide el API.
- Compresión: las respuestas del API van cifradas, así que se comprimen antes de cifrarse
  (`backend/src/common/crypto/payload-compression.ts`) según lo que el cliente pida en
  `X-Payload-Accept`: la app pide Brotli (paquete `brotli`) y la web lo que el navegador abra
  solo (Brotli o deflate). Los archivos de la web salen de la imagen ya comprimidos con Brotli
  (`deploy/precompress.mjs`).
- Caché: Redis (`backend/src/cache`, opcional con `REDIS_URL`) guarda solo el portal público
  (`portal/public-catalog.cache.ts`) y se vacía solo al guardar una entidad de su lista
  `SOURCES`. Si una ruta pública nueva depende de otra entidad, agrégala ahí; una escritura con
  SQL directo debe llamar a `invalidate`. No se cachean sesiones ni datos de pacientes.
- Textos en `i18n/es/*.ts`, idénticos en los dos lados. Solo español de México.
- La referencia del API está en `docs/api/`. Al cambiar una ruta, actualízala.
- Mientras `SIMULATED_SERVICES=true`, cobros y timbrado son simulados
  (`backend/src/common/simulated.ts`). El correo depende de `SMTP_HOST`: con él sale de verdad
  (Brevo); sin él se escribe en el log y los códigos son `000000`.

## Comandos

```sh
npm run dev      # API :3000, web :4200 y Metro (requiere PostgreSQL y los .env; ver README)
npm test         # paridad web/app + pruebas de API, web y app
npm run lint
npm run build
```
