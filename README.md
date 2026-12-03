# Nítido

El sistema completo para ópticas de todo México: pacientes y expediente, examen de la vista,
agenda, punto de venta, órdenes de laboratorio, inventario, seguimiento de clientes, caja y
facturación CFDI 4.0, para una o muchas sucursales. Se vende por suscripción. Un producto de
Zelunko, con la misma forma de trabajo, sistema de diseño y despliegue que MyColumn, Inkify y
RentaFácil.

| Carpeta | Qué es | Tecnología |
| --- | --- | --- |
| `backend/` | API: cuentas, ópticas, portal público, inventario, pacientes, ventas, caja… | NestJS 11 + TypeORM + PostgreSQL |
| `frontend/` | La web: el portal público en `/` y el sistema de la óptica en `/panel` | Angular 22 (standalone, signals) + Tailwind 4 |
| `mobile/` | La app de iOS y Android para el personal (las mismas pantallas que `/panel`) | React Native 0.87 |
| `deploy/` | Despliegue en el servidor de Zelunko | Docker Compose + Caddy |
| `docs/` | De qué va el producto (`producto.md`) y la referencia del API (`api/`) | |

## La web

| Ruta | Qué es |
| --- | --- |
| `/` | Portal: buscador de lentes, lentes recientes y ópticas |
| `/lentes`, `/lentes/:id` | Búsqueda en todas las ópticas y detalle con existencia por sucursal y **Apartar** |
| `/opticas`, `/opticas/:slug` | Directorio y perfil de cada óptica con su catálogo |
| `/cuenta/registro`, `/cuenta/entrar`, `/cuenta/perfil`… | Cuenta del cliente, con correo verificado |
| `/mis-apartados` | Sus apartados: chat con la óptica, cita para recogerlos y cancelar |
| `/para-opticas` | Presentación del sistema para dueños |
| `/terms`, `/privacy` | Textos legales (provisionales) |
| `/panel/login`, `/panel/register`, … | Acceso del personal |
| `/admin` | Consola de la plataforma: resumen, ópticas, clientes y el interruptor de cobro |
| `/panel` | El sistema: inicio, apartados, ventas, pacientes, agenda, laboratorio, inventario, seguimiento, caja, facturas, reportes y la configuración de la óptica |

Hay tres tipos de usuario, cada uno con su propio acceso y su propia sesión: el **cliente**
(portal), el **personal de una óptica** (`/panel` y la app) y el **administrador de la
plataforma** (`/admin`, se crea con `ADMIN_EMAIL` y `ADMIN_PASSWORD` al desplegar).

Cada pantalla de `/panel` vive en `frontend/src/app/panel/<pantalla>/` y tiene su par en
`mobile/src/app/pages/<pantalla>/`. El portal público solo existe en la web.

## Qué hace

| Módulo | Qué resuelve |
| --- | --- |
| Pacientes y expediente | Historia clínica visual, graduaciones y cada par que se ha llevado |
| Examen de la vista | Refracción, agudeza visual, queratometría, lentes de contacto y receta |
| Agenda | Citas por optometrista y sucursal, con recordatorio por WhatsApp |
| Punto de venta | Armazón + micas + tratamientos, cotizaciones, anticipos, apartados y abonos |
| Órdenes de laboratorio | Estado de cada trabajo (pedido → laboratorio → biselado → listo → entregado) y aviso al paciente |
| Inventario | Armazones, micas, lentes de contacto y accesorios; código de barras y traspasos |
| Seguimiento de clientes | Revisión anual, reposición de lentes de contacto, garantías y cumpleaños |
| Caja y facturación | Cortes, comisiones y CFDI 4.0 |
| Sucursales y permisos | Dueño, optometrista, vendedor, caja y laboratorio |
| Reportes | Ventas, productos, trabajos atrasados y saldos por cobrar |

## Lo que todavía es simulado

Con `SIMULATED_SERVICES=true` (así viene) nada sale a un proveedor:

| Qué | Hoy | Para hacerlo real |
| --- | --- | --- |
| Códigos de activación y de contraseña (personal y clientes) | Siempre `000000` | Brevo por SMTP (`SMTP_*`): con `SMTP_HOST` el correo y los códigos ya son reales |
| Correos | Se escriben en el log del API | Igual |
| Suscripción de la óptica | Tarjeta de prueba que no cobra (`4242…` aprueba, `…0002` rechaza) | Llaves de Conekta (`CONEKTA_*`) |
| Notificaciones con la app cerrada (push) | No hay: la campanita y el tiempo real funcionan con la web o la app abiertas | Requiere cuentas de Apple y Google y configuración nativa |
| Avisos por WhatsApp/SMS a pacientes | Quedan en la tabla `messages`; el personal los manda con su WhatsApp desde el enlace | Falta elegir proveedor |
| Facturas CFDI | Apagadas (`INVOICING_ENABLED`): no aparecen en la web ni en la app y `/api/invoices` responde 404 | Contratar un PAC, integrarlo y encender `INVOICING_ENABLED` en el API y en `core/utils/features.ts` (web y app) |

Los pagos de mostrador (efectivo, tarjeta, transferencia) solo se registran: no pasan por
ninguna pasarela. Los precios de los planes (`backend/src/billing/plans.ts`) son provisionales.

## Dos reglas para todo el proyecto

1. **La web y la app van de la mano.** Cada pantalla existe en las dos con los mismos textos y
   datos. Lo que no tiene interfaz (`core/product`, y después `core/models` y `core/utils`) es
   copia idéntica en `frontend/src/app/` y `mobile/src/app/`: si cambias uno, cambia el otro.
   `npm run check:parity` lo verifica.
2. **Alcance nacional.** Pesos, IVA, CFDI 4.0, los 32 estados, zona horaria por sucursal y
   multisucursal desde el modelo de datos.

El detalle está en [`CLAUDE.md`](CLAUDE.md), y de qué va el producto completo (el portal público
y el sistema de la óptica) en [`docs/producto.md`](docs/producto.md).

## Arrancar en local

Requisitos: Node 22+, PostgreSQL y, para la app, Xcode / Android Studio.

```sh
npm install                 # instala backend, frontend y mobile
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp mobile/.env.example mobile/.env
npm --prefix backend run crypto:keygen   # imprime el par de llaves del cifrado
```

`crypto:keygen` imprime `PAYLOAD_PRIVATE_KEY=…` (va en `backend/.env`) y la pública, que va en
`NG_APP_PAYLOAD_PUBLIC_KEY` (`frontend/.env`) y en `APP_PAYLOAD_PUBLIC_KEY` (`mobile/.env`). En
`backend/.env` pon también `JWT_SECRET` (`openssl rand -hex 48`) y tu usuario de PostgreSQL. Con
`DB_SYNCHRONIZE=true` la base y el esquema se crean solos.

```sh
npm run dev                 # API (3000), web (4200) y Metro
npm run ios                 # o: npm run android
SEED_DEMO_PASSWORD=<12 o más> npm --prefix backend run seed:demo   # óptica de demostración
```

- Web: `http://localhost:4200` · API: `http://localhost:3000/api/health` · Swagger: `/api/docs`
- La óptica de demostración entra en `/panel/login` con `demo@nitido.zelunko.com`, y su cliente
  de ejemplo (con un apartado, chat y cita) en `/cuenta/entrar` con `cliente@nitido.zelunko.com`;
  los dos con la contraseña que pusiste.

En iOS, la primera vez: `cd mobile/ios && bundle install && bundle exec pod install`.

Al cambiar una entidad: `npm --prefix backend run migration:generate src/migrations/<Nombre>`.

## Pruebas

```sh
npm test       # paridad web/app + unitarias y e2e del API, web y app
npm run lint   # API y app (eslint + tsc)
```

## Sistema de diseño

Es el de Zelunko (`Zelunko/docs/sistema-de-diseno.md`). Lo único propio de Nítido son los valores
de color, iguales en la web y en la app:

| Rol | Valor |
| --- | --- |
| `brand` / `brand-strong` | `#33207A` / `#1A1040` (violeta) |
| `accent` | `#FFC233` (ámbar) |
| `accent-strong` (texto) | `#8A5B00` |

Están en `frontend/src/styles.css` (`@theme`) y `mobile/src/app/shared/theme/colors.ts`. El logo
actual es provisional (una lente con su reflejo + el nombre).

## Desplegar

Ver [`deploy/README.md`](deploy/README.md). Queda en `https://nitido.zelunko.com`, detrás del
proxy `zelunko-edge`.
