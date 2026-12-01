# Nítido

El sistema completo para ópticas de todo México: pacientes y expediente, examen de la vista,
agenda, punto de venta, órdenes de laboratorio, inventario, seguimiento de clientes, caja y
facturación CFDI 4.0, para una o muchas sucursales. Se vende por suscripción. Un producto de
Zelunko, con la misma forma de trabajo, sistema de diseño y despliegue que MyColumn, Inkify y
RentaFácil.

| Carpeta | Qué es | Tecnología |
| --- | --- | --- |
| `backend/` | API | NestJS 11 |
| `frontend/` | La web: landing en `/` | Angular 22 (standalone, signals) + Tailwind 4 |
| `mobile/` | La app de iOS y Android (las mismas pantallas que la web) | React Native 0.87 |
| `deploy/` | Despliegue en el servidor de Zelunko | Docker Compose + Caddy |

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

Hoy existe la landing (web) y la pantalla de bienvenida (app); los módulos se construyen sobre
esta base.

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

Requisitos: Node 22+ y, para la app, Xcode / Android Studio.

```sh
npm install                 # instala backend, frontend y mobile
npm run dev                 # API (3000), web (4200) y Metro
npm run ios                 # o: npm run android
```

- API: `http://localhost:3000/api/health`
- Web: `http://localhost:4200` (redirige `/api` al API)

En iOS, la primera vez: `cd mobile/ios && bundle install && bundle exec pod install`.

## Pruebas

```sh
npm test
npm run lint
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
actual es provisional (una lente con su reflejo + el nombre). La app usa por ahora la tipografía
del sistema; falta incluir Plus Jakarta Sans.

## Desplegar

Ver [`deploy/README.md`](deploy/README.md). Queda en `https://nitido.zelunko.com`, detrás del
proxy `zelunko-edge`.
