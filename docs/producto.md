# Nítido: de qué va

Nítido es el sistema para ópticas de todo México. Tiene dos caras que comparten los mismos datos:
un **portal público** donde la gente encuentra su óptica y aparta lentes, y un **sistema
operativo** con el que el dueño y su personal llevan la óptica. La meta es ser el más completo del
mercado. Es un producto de Zelunko y se vende a la óptica por suscripción.

## 1. Portal público (para la gente)

Es la raíz del sitio. Funciona como un catálogo tipo ecommerce, **sin cobro en línea por ahora**.

Lo que la gente puede hacer:

- Buscar ópticas (por nombre, ciudad, estado o cercanía) y ver el perfil de cada una: sucursales,
  horarios, cómo llegar y contacto.
- Ver los modelos que cada óptica tiene en venta, con fotos, precio y existencia real.
- Elegir un modelo y **apartarlo** en una sucursal.
- Dejar sus datos de contacto para que la óptica le dé seguimiento.

Lo que **no** hace el portal por ahora: cobrar, vender, enviar ni entregar. Todo eso lo hace la
óptica con su sistema. No se construye carrito con pago, pasarela ni envíos hasta que se decida.

### Lo que hay que cuidar para que funcione

1. **Apartados que nadie recoge.** Un apartado sin pago bloquea una pieza. Por eso vencen solos
   (48 horas como punto de partida, configurable por óptica), la óptica los confirma o rechaza, y
   hay que tener cuenta de cliente (con el correo verificado) para apartar. Hay un límite de
   apartados activos por cuenta y óptica. La cuenta abre además el chat con la óptica y la cita
   para recoger lo apartado.
2. **Existencia real.** El portal lee del mismo inventario que descuenta el punto de venta. Si una
   pieza se vende en mostrador, deja de aparecer disponible en ese momento. Nunca hay un catálogo
   público capturado aparte.
3. **Datos de contacto.** Al pedir nombre y teléfono hay aviso de privacidad y consentimiento
   desde el primer día (LFPDPPP). Los datos son de la óptica a la que se le apartó, no de todas.
4. **Puerta abierta al cobro.** El apartado se modela como un pedido sin pago. Así, agregar después
   un anticipo o el pago en línea es sumar un paso, no rehacer el portal.

## 2. Sistema operativo (para el dueño y su personal)

| Módulo | Qué resuelve |
| --- | --- |
| Pacientes y expediente | Historia clínica visual, graduaciones y cada par que se ha llevado |
| Examen de la vista | Refracción, agudeza visual, queratometría, lentes de contacto y receta |
| Agenda | Citas por optometrista y sucursal, con recordatorio por correo (WhatsApp cuando haya proveedor) |
| Punto de venta | Armazón + micas + tratamientos, cotizaciones, anticipos, apartados y abonos |
| Órdenes de laboratorio | Estado de cada trabajo (pedido → laboratorio → biselado → listo → entregado) y aviso al paciente |
| Inventario | Armazones por marca, modelo, color y calibre; micas, lentes de contacto y accesorios; código de barras y traspasos |
| Publicación en el portal | Qué piezas del inventario se muestran al público, con sus fotos y precio |
| Probador virtual | La gente se prueba el armazón con la cámara desde el portal, a tamaño real; la óptica sube una foto de frente y una de perfil y el sistema las valida |
| Apartados del portal | Bandeja de apartados: confirmar, rechazar, convertir en cita o en venta |
| Seguimiento de clientes | Prospectos del portal, revisión anual, reposición de lentes de contacto, garantías y cumpleaños |
| Caja y facturación | Cortes, comisiones y CFDI 4.0 |
| Sucursales y permisos | Dueño, optometrista, vendedor, caja y laboratorio |
| Reportes | Ventas, productos, trabajos atrasados, saldos por cobrar y apartados que sí se vendieron |
| Suscripción | El plan con el que la óptica paga Nítido |

## 3. Cómo se conectan las dos caras

```
Inventario de la óptica ──publica──▶ Catálogo del portal
                                          │ la gente aparta y deja sus datos
                                          ▼
Punto de venta / cita ◀──convierte── Apartado (pedido sin pago) ──▶ Seguimiento de clientes
```

- Una pieza se publica desde el inventario; no se captura dos veces.
- Un apartado reserva la pieza en el inventario y entra a la bandeja de la óptica.
- Quien aparta queda como prospecto en el seguimiento de clientes de esa óptica.
- Al llegar la persona, el apartado se convierte en venta en el punto de venta.

## 4. Reglas de todo el proyecto

- **La web y la app van de la mano.** Ver `CLAUDE.md`.
- **Alcance nacional.** Pesos, IVA, CFDI 4.0, 32 estados, zona horaria por sucursal y multisucursal
  desde el modelo de datos. La búsqueda de ópticas es por estado y ciudad de todo el país.

## 5. Pendiente de decidir

- **App para el público.** Hoy el público usa solo la web y la app es del personal; falta
  confirmar que se queda así.
- **Proveedores.** Brevo (correo) y Conekta (suscripción) se conectan con variables de entorno;
  falta elegir proveedor de WhatsApp/SMS y PAC para timbrar facturas.
- **Tienda en línea.** El cliente ya tiene cuenta con correo verificado, pensando en vender en
  línea después; cobro y envíos siguen fuera de alcance.
- **Cobro en línea, anticipos y envíos.** Fuera de alcance por ahora.
