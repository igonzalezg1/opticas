# API: ventas, laboratorio, caja, facturación y reportes

Todas las rutas llevan el prefijo `/api`, piden sesión (`Authorization: Bearer`) y son de la óptica de quien
llama: un id de otra óptica responde `404`. El personal asignado a una sucursal (`user.branchId`) solo ve
y opera esa sucursal; el dueño elige con `branchId` (si no manda, se usa la primera sucursal activa).
Dinero: `number` en pesos con IVA incluido. Fechas de filtro (`from`, `to`): `YYYY-MM-DD` en la zona
horaria de cada sucursal. Errores: `{ statusCode, message, code? }`; abajo solo se listan los `code`.

Roles: `owner` (dueño), `seller`, `cashier` (caja), `optometrist`, `lab`. El dueño entra siempre.

```ts
type SaleStatus = 'quote' | 'open' | 'paid' | 'cancelled';
type PaymentMethod = 'cash' | 'card' | 'transfer' | 'msi' | 'other';
type ProductKind = 'frame' | 'sunglasses' | 'lens' | 'contact_lens' | 'accessory' | 'service';
type LabOrderStatus = 'ordered' | 'in_lab' | 'beveling' | 'ready' | 'delivered' | 'cancelled';
type Page<T> = { items: T[]; total: number; page: number; limit: number };
// ?page (>=1), ?limit (1-100, 20 por omisión), ?q (máx. 80)

interface EyeRx { sphere?: number | null; cylinder?: number | null; axis?: number | null; add?: number | null;
  prism?: number | null; prismBase?: 'up' | 'down' | 'in' | 'out' | null; acuity?: string | null }
interface Prescription { od: EyeRx; os: EyeRx; pdFar?: number | null; pdNear?: number | null;
  pdRight?: number | null; pdLeft?: number | null; fittingHeight?: number | null }
interface LensDetail { design?: string | null; material?: string | null; treatments?: string[];
  tint?: string | null; notes?: string | null }
interface Person { id: number; name: string | null }
interface PatientRef { id: number; name: string; phone: string | null }
interface FileRef { id: string; name: string; mime: string; size: number; url: string } // url = /api/files/:id
```

Cambios en vivo (venta, orden de laboratorio) por WebSocket: `sale.updated` y `lab.updated`, en [`tiempo-real.md`](tiempo-real.md).

## Ventas

Ver y listar: todo el personal. Crear, cobrar, convertir, editar, entregar: `owner`, `seller`, `cashier`.
Anular un pago: `owner`, `cashier`. Cancelar: solo `owner`.

### `POST /sales`

Una sola transacción: si algo falla no queda venta, folio, existencia ni pago a medias.

```ts
interface CreateSaleBody {
  status: 'quote' | 'sale';              // obligatorio
  branchId?: number;                     // con reservationId, la del apartado
  patientId?: number;
  sellerId?: number;                     // solo owner/cashier pueden vender a nombre de otro
  examId?: number;                       // sin prescription, copia la receta del examen
  prescription?: Prescription;
  prescriptionFileId?: string;           // id de POST /files: la receta firmada (ver "Receta firmada")
  reservationId?: number;                // solo status 'sale'
  discount?: number;                     // descuento general, <= suma de partidas
  notes?: string;
  items: Array<{                         // 1 a 50
    productId?: number;                  // toma kind, descripción y precio del producto
    kind?: ProductKind;                  // partida libre (sin productId): kind, description y unitPrice obligatorios
    description?: string;
    quantity: number;                    // entero >= 1
    unitPrice?: number;                  // con productId solo lo cambia el dueño
    discount?: number;                   // <= quantity * unitPrice
    lensDetail?: LensDetail;
    warrantyMonths?: number;             // 1-120; agenda seguimiento de garantía al entregar
  }>;
  payments?: Array<{ method: PaymentMethod; amount: number; reference?: string }>; // solo 'sale'
  labOrder?: { labName?: string; promisedOn?: string; frameDescription?: string; notes?: string;
    lensDetail?: LensDetail };           // solo 'sale'; exige receta
}
```

Respuesta `201`: `SaleDetail` (ver `GET /sales/:id`). Folio: `C-000001` cotización, `V-000001` venta (por sucursal).

Reglas: cotización no mueve existencias ni acepta pagos, orden de laboratorio ni apartado. Venta: baja
existencia por partida con producto (las piezas apartadas se consumen de lo apartado). Con `reservationId`
el apartado debe tener la pieza en `items`; queda `fulfilled` y su seguimiento se cierra; si no se manda
`patientId` se usa el del apartado. Con paciente: deja de ser prospecto; si hay lentes de contacto se
agenda `contact_lens_refill` a 3 meses. `status` resultante: `paid` si `paid >= total`, si no `open`.
El efectivo exige caja abierta en la sucursal; todo pago se liga a la caja abierta si la hay.
La orden de laboratorio toma `lensDetail` de `labOrder` o de la primera partida `lens`, y
`frameDescription` del primer armazón/lente de sol.

Errores: `PRESCRIPTION_FILE_REQUIRED` y `FILE_NOT_FOUND` (400, ver "Receta firmada"), `OUT_OF_STOCK` (409), `RESERVATION_INACTIVE` (409), `RESERVATION_BRANCH_MISMATCH` (400),
`RESERVATION_ITEM_MISSING` (400), `CASH_CLOSED` (409), `PAYMENT_EXCEEDS_BALANCE` (400),
`PRESCRIPTION_REQUIRED` (400), `ITEM_INCOMPLETE` (400), `PRODUCT_INACTIVE` (409), `QUOTE_NO_PAYMENTS` /
`QUOTE_NO_LAB_ORDER` / `QUOTE_NO_RESERVATION` (400). 403 si un no-dueño manda `unitPrice` distinto al del
producto o un `sellerId` ajeno sin ser dueño/caja.

### `GET /sales`

Query: `status?: SaleStatus`, `branchId?`, `patientId?`, `sellerId?`, `from?`, `to?` (por fecha de creación),
`q?` (folio, nombre o teléfono del paciente), `withBalance?: boolean` (`open` con saldo), `page`, `limit`.

```ts
type SaleSummary = {
  id: number; folio: string; status: SaleStatus; branchId: number; createdAt: string;
  deliveredAt: string | null; total: number; paid: number; balance: number; // balance 0 si está cancelada
  patient: PatientRef | null; seller: Person;
};
// Respuesta: Page<SaleSummary>
```

### `GET /sales/:id`

```ts
interface SaleDetail extends SaleSummary {
  branch: { id: number; name: string; timezone: string };
  examId: number | null; prescription: Prescription | null; notes: string | null;
  prescriptionFile: FileRef | null;      // la receta firmada, si se adjuntó
  cancelledAt: string | null; cancelReason: string | null;
  subtotal: number;                      // suma de partidas; total = subtotal - discount
  discount: number;
  items: Array<{ id: number; productId: number | null; kind: ProductKind; description: string;
    quantity: number; unitPrice: number; discount: number; total: number;
    lensDetail: LensDetail | null; warrantyMonths: number | null }>;
  payments: Array<{ id: number; method: PaymentMethod; amount: number; reference: string | null;
    cashSessionId: number | null; createdAt: string; voidedAt: string | null; receivedBy: Person }>;
  labOrders: Array<{ id: number; folio: string; status: LabOrderStatus; promisedOn: string | null;
    labName: string | null }>;
  invoice: { id: number; series: string; folio: string; uuid: string; status: 'stamped' | 'cancelled';
    stampedAt: string } | null;          // la vigente
  reservation: { id: number; code: string; status: string } | null;
}
```

### `PATCH /sales/:id`

Body (todo opcional): `notes`, `items`, `discount`, `patientId`, `examId`, `prescription`, `prescriptionFileId`.
Las notas y `prescriptionFileId` siempre (así se adjunta la receta firmada a una venta anterior; `null` la quita, y en una
venta con receta a mano no se puede quitar: `400 PRESCRIPTION_FILE_REQUIRED`); lo demás solo mientras es cotización
(`409 SALE_LOCKED`). Responde `SaleDetail`.

### `POST /sales/:id/convert`

Body: `{ payments?, labOrder?, prescriptionFileId? }` (mismos tipos que arriba). Cotización → venta con folio `V-`, mueve
existencias y aplica las mismas reglas que crear (incluida la receta firmada: si la cotización tiene receta a mano y
no tiene archivo, se manda aquí o antes con `PATCH`). `409 NOT_A_QUOTE` si no es cotización. Responde `SaleDetail`.

### Receta firmada

Una receta puede llegar a la venta de dos formas: tomada de un examen de la óptica (`examId`) o capturada a mano
(`prescription` sin `examId`). **Con receta capturada a mano se exige el archivo de la receta firmada** (la foto o el PDF
que trae el paciente): sube el archivo con `POST /files` y manda su id en `prescriptionFileId`.

- Al crear una **venta** (`status: 'sale'`) y al **convertir** una cotización: si hay receta y no hay `examId`, sin archivo responde `400 { code: 'PRESCRIPTION_FILE_REQUIRED' }`.
- Una **cotización** se guarda sin archivo; no se convierte sin él.
- Con receta de un examen propio (`examId`) no se exige, pero se puede adjuntar.
- El archivo debe ser de la óptica (`400 FILE_NOT_FOUND` si no existe o es de otra).
- `GET /sales/:id` regresa `prescriptionFile` y `GET /lab-orders/:id` lo trae desde su venta, para que el laboratorio vea la receta original.
- Un archivo que no queda ligado a ninguna venta en 24 h se borra.

### `POST /sales/:id/payments`

Body: `{ method: PaymentMethod; amount: number; reference?: string }`. No puede exceder el saldo
(`400 PAYMENT_EXCEEDS_BALANCE`); pasa a `paid` al liquidar. Errores: `CASH_CLOSED` (409),
`QUOTE_NO_PAYMENTS` (409), `SALE_CANCELLED` (409). Responde `SaleDetail`.

### `POST /sales/:id/payments/:paymentId/void`

Sin body. Anula el pago y recalcula `paid` y `status`. Errores: `PAYMENT_VOIDED` (409), `SALE_CANCELLED` (409).
Responde `SaleDetail`.

### `POST /sales/:id/deliver`

Body: `{ force?: boolean }` (`force` solo el dueño; con saldo pendiente exige `force: true`). Marca
`deliveredAt` y agenda seguimiento `warranty` 30 días antes de que venza cada garantía (si hay paciente).
Errores: `BALANCE_PENDING`, `ALREADY_DELIVERED`, `SALE_NOT_DELIVERABLE` (409). Responde `SaleDetail`.

### `POST /sales/:id/cancel`

Body: `{ reason: string }` (3-200). Regresa existencias, anula pagos vigentes y cancela las órdenes de
laboratorio no entregadas. Errores: `INVOICED` (409, hay factura vigente), `ALREADY_CANCELLED` (409).
Responde `SaleDetail`.

### `GET /sales/:id/ticket`

```ts
interface Ticket {
  optica: { name: string; phone: string | null; rfc: string | null; legalName: string | null };
  branch: { name: string; street: string | null; neighborhood: string | null; city: string | null;
    state: string | null; postalCode: string | null; phone: string | null; timezone: string };
  folio: string; status: SaleStatus;
  date: string;                          // 'YYYY-MM-DD HH:mm' en la zona de la sucursal
  seller: string | null; patient: string | null;
  items: Array<{ description: string; quantity: number; unitPrice: number; discount: number; total: number }>;
  subtotal: number; discount: number; total: number;
  tax: { subtotal: number; tax: number }; // desglose de IVA 16% del total
  payments: Array<{ method: PaymentMethod; amount: number; reference: string | null }>; // vigentes
  paid: number; balance: number;
}
```

## Laboratorio

Leer: todo el personal. Crear, editar y cambiar estado: `owner`, `lab`, `seller`, `optometrist`.

```ts
type LabOrderSummary = {
  id: number; folio: string; status: LabOrderStatus; branchId: number; saleId: number; saleFolio: string | null;
  patient: PatientRef | null; labName: string | null; frameDescription: string | null;
  promisedOn: string | null; late: boolean; notifiedAt: string | null; createdAt: string;
};
```

- `GET /lab-orders` — query `status?`, `branchId?`, `late?: boolean` (`promisedOn` pasado en la zona de la sucursal y sin entregar ni cancelar), `q?` (folio de la orden, de la venta o paciente), `page`, `limit`. Responde `Page<LabOrderSummary>`.
- `GET /lab-orders/board?branchId=` — `{ counts: Record<LabOrderStatus, number>; late: number }`.
- `GET /lab-orders/:id`:

```ts
interface LabOrderDetail extends LabOrderSummary {
  branch: { id: number; name: string };
  prescription: Prescription; lensDetail: LensDetail; notes: string | null;
  prescriptionFile: FileRef | null;      // la receta firmada de su venta
  sale: { id: number; folio: string | null; status: SaleStatus | null; total: number; paid: number; balance: number };
  history: Array<{ status: LabOrderStatus; at: string; userId: number | null; userName: string | null; note?: string | null }>;
  whatsappLink: string | null;           // wa.me al paciente con el aviso de "listo"
}
```

- `POST /lab-orders` — `{ saleId: number; labName?; promisedOn?: 'YYYY-MM-DD'; frameDescription?; notes?; lensDetail?; prescription? }`. Venta existente, no cotización ni cancelada (`409 SALE_NOT_ORDERABLE`); sin receta en el body ni en la venta, `400 PRESCRIPTION_REQUIRED`; con receta a mano (la del body o la de la venta sin examen) y la venta sin archivo de receta firmada, `400 PRESCRIPTION_FILE_REQUIRED`. Responde `LabOrderDetail`.
- `PATCH /lab-orders/:id` — `{ labName?, promisedOn?, notes?, lensDetail?, frameDescription? }` (`null` limpia). `409 LAB_ORDER_CLOSED` si está entregada o cancelada.
- `POST /lab-orders/:id/status` — `{ status: LabOrderStatus; note?: string }`. Solo avanza (`ordered → in_lab → beveling → ready → delivered`, se puede saltar) o cancela; retroceder solo el dueño; una cancelada ya no cambia. `409 INVALID_TRANSITION` / `LAB_ORDER_CLOSED`.
  - `ready`: aviso por correo al paciente si tiene correo (`notifiedAt`), seguimiento `pickup` a 3 días (`refType: 'lab_order'`).
  - `delivered`: cierra ese seguimiento; si todas las órdenes no canceladas de la venta están entregadas y la venta no tiene `deliveredAt`, la marca (y agenda las garantías).
  - `cancelled`: cierra el seguimiento.

## Archivos privados (receta firmada)

Solo personal de la óptica. Son datos de salud: **nunca públicos** (a diferencia de `/api/media`), siempre con sesión y de la misma óptica.

### `POST /files`
Body `{ name: string; data: string }`: `data` es el archivo en base64, con o sin prefijo `data:...;base64,`. Límite de 30 por minuto. Tipos permitidos: PDF, JPEG, PNG y WebP, validados por los primeros bytes (no por la extensión ni por el tipo que declare el cliente); máximo 10 MB. Las imágenes se normalizan (rotación EXIF aplicada, máximo 2400 px por lado, sin metadatos); los PDF se guardan tal cual. `name` se sanea (sin rutas ni caracteres de control, máx. 120).

`201 { id: string; name: string; mime: string; size: number }` (`size` en bytes ya normalizado). Errores `400`: `FILE_TYPE_NOT_ALLOWED`, `FILE_TOO_LARGE`, archivo vacío o ilegible.

### `GET /files/:id`
Regresa el archivo binario (no JSON) con su `Content-Type`, `Content-Disposition: inline; filename=…` y `Cache-Control: private, no-store`. `404` si no existe, es de otra óptica o (para quien trabaja en una sucursal) no lo subió su sucursal ni está ligado a una venta de ella; `401` sin sesión y `403` con sesión de cliente. La respuesta binaria sale tal cual aunque la petición vaya cifrada (`X-Payload-Key`); los errores sí salen cifrados.

Para mostrarlo: pide el archivo con la sesión (la etiqueta `<img>` o un `<iframe>` apuntando a la URL no mandan el encabezado ni el cifrado), conviértelo a un `blob:` y úsalo en `<img>` o `<iframe>`; el proxy prohíbe embeber `/api/*` en marcos (`frame-ancestors 'none'`).

## Caja

`owner`, `cashier`, `seller`. Una caja abierta por sucursal.

```ts
interface CashSessionDetail {
  id: number; branch: { id: number; name: string };
  openedAt: string; closedAt: string | null; openedBy: Person; closedBy: Person | null;
  openingAmount: number;
  expectedAmount: number | null; countedAmount: number | null; difference: number | null; // al cerrar
  notes: string | null;
  totals: {
    byMethod: Record<PaymentMethod, number>; paymentsCount: number; paymentsTotal: number;
    cashIn: number; cashOut: number;
    expectedCash: number;                // fondo + efectivo + entradas - salidas
  };
  payments: Array<{ id: number; saleId: number; saleFolio: string | null; method: PaymentMethod; amount: number;
    reference: string | null; createdAt: string; voidedAt: string | null; receivedBy: Person }>;
  movements: Array<{ id: number; type: 'in' | 'out'; amount: number; reason: string; createdAt: string; user: Person }>;
}
```

- `GET /cash/current?branchId=` — `CashSessionDetail` de la caja abierta o `null` (cuerpo JSON `null`).
- `POST /cash/open` — `{ branchId?; openingAmount: number }` (>= 0). `409 CASH_ALREADY_OPEN`.
- `POST /cash/movements` — `{ branchId?; type: 'in' | 'out'; amount: number; reason: string }`. `409 CASH_CLOSED` sin caja abierta; `409 INSUFFICIENT_CASH` si una salida excede el efectivo esperado. Responde la caja actual.
- `POST /cash/close` — `{ branchId?; countedAmount: number; notes?: string }`. `expectedAmount = fondo + pagos en efectivo no anulados + entradas - salidas`; `difference = contado - esperado` (negativo = faltante). Responde `CashSessionDetail`. `409 CASH_CLOSED` si no hay caja abierta.
- `GET /cash/sessions?branchId&from&to&page&limit` — `Page<{ id; branchId; openedAt; closedAt; openedBy; closedBy; openingAmount; expectedAmount; countedAmount; difference }>` (por fecha de apertura).
- `GET /cash/sessions/:id` — `CashSessionDetail`.

## Facturación CFDI 4.0 (simulada)

Apagada por ahora: sin `INVOICING_ENABLED=true` en el API todas las rutas de `/invoices` responden
`404`, y la web y la app ocultan sus pantallas (`INVOICING_ENABLED` en `core/utils/features.ts`).

`owner` y `cashier`. Mientras no hay PAC el timbrado es simulado: `simulated: true` y el folio fiscal no vale ante el SAT.

```ts
interface FiscalData { rfc: string; legalName: string; taxRegime: string /* '605' */; cfdiUse: string /* 'D01' */; postalCode: string /* 5 dígitos */ }
```

- `GET /invoices/catalogs` → `{ taxRegimes, cfdiUses, paymentForms, paymentMethods }`, cada uno `Array<{ key: string; description: string }>` (subconjunto del SAT).
- `POST /invoices` — `{ saleId: number; receiver?: FiscalData; paymentForm?: string; paymentMethod?: 'PUE' | 'PPD'; saveReceiver?: boolean }`.
  - `receiver` por omisión: datos fiscales del paciente. `paymentMethod` por omisión `PUE` si la venta está liquidada, si no `PPD`. `paymentForm` por omisión la del método de pago dominante (`01` efectivo, `03` transferencia, `04` tarjeta), o `99` si es `PPD`. Importes con IVA 16% desglosado del total. `saveReceiver` guarda el receptor en el paciente.
  - Errores: `FISCAL_REQUIRED` (409, la óptica no capturó sus datos fiscales), `RECEIVER_REQUIRED` (400), `ALREADY_INVOICED` (409), `SALE_NOT_INVOICEABLE` (409, cotización o cancelada).
  - Responde `InvoiceDetail` (`201`).
- `GET /invoices?status=stamped|cancelled&from&to&q&page&limit` — `q`: folio, folio de venta, UUID, RFC o razón social del receptor. `Page<{ id; series; folio; uuid; status; saleId; saleFolio; receiver: { rfc; legalName }; total; paymentMethod; simulated; stampedAt; cancelledAt }>`.
- `GET /invoices/:id` — lista para imprimir:

```ts
interface InvoiceDetail {
  id: number; status: 'stamped' | 'cancelled'; series: string; folio: string; uuid: string;
  simulated: boolean; legend: string | null; // leyenda de que es simulada
  stampedAt: string; stampedLocal: string; cancelledAt: string | null; cancelReason: string | null;
  sale: { id: number; folio: string }; branch: { id: number; name: string; postalCode: string | null };
  issuer: FiscalData & { taxRegimeName: string | null };
  receiver: FiscalData & { taxRegimeName: string | null; cfdiUseName: string | null };
  paymentForm: string; paymentFormName: string | null; paymentMethod: string; paymentMethodName: string | null;
  concepts: Array<{ description: string; quantity: number; unitPrice: number; discount: number;
    amount: number; subtotal: number; tax: number }>; // amount = importe de la partida con IVA
  saleDiscount: number;                  // descuento general de la venta
  subtotal: number; tax: number; total: number; // total de la venta, desglosado
}
```

- `POST /invoices/:id/cancel` — `{ reason: string }`. `409 ALREADY_CANCELLED`. Cancelada la factura se puede facturar de nuevo la venta.

## Reportes

`owner`, salvo comisiones (también `seller`, solo las suyas). Query común: `from`, `to` (obligatorios, `YYYY-MM-DD`,
máximo 366 días: `400 RANGE_TOO_LARGE`) y `branchId?` (sin él, todas las sucursales, cada una con su zona).
El personal de una sola sucursal queda limitado a ella.

- `GET /reports/sales?groupBy=day|branch|seller|method` (por omisión `day`):

```ts
interface SalesReport {
  from: string; to: string; groupBy: string;
  summary: { sales: number; sold: number; collected: number; discounts: number; averageTicket: number };
  // ventas no canceladas ni cotizaciones creadas en el rango; collected = pagos no anulados recibidos en el rango
  breakdown: Array<{ key: string; label: string; sales: number; sold: number; discounts: number;
    collected: number; payments: number }>;
  // key: 'YYYY-MM-DD' | id de sucursal | id de vendedor | método de pago (con method solo hay collected y payments)
}
```

- `GET /reports/products?limit=` (1-100, 20) → `{ from; to; items: Array<{ productId: number | null; kind; description; brand: string | null; model: string | null; units: number; amount: number }> }`, de mayor a menor por piezas.
- `GET /reports/commissions` → `{ from; to; items: Array<{ seller: Person; sales: number; sold: number; commissionRate: number; commission: number }>; totals: { sales; sold; commission } }`. Cuenta ventas `paid` cuyo último pago vigente cae en el rango.
- `GET /reports/receivables` → `{ from; to; items: Array<{ saleId; folio; branchId; patient: PatientRef | null; createdAt; total; paid; balance; daysSinceSale }>; totalBalance }` (ventas `open` con saldo creadas en el rango).
- `GET /reports/lab` → `{ from; to; total; byStatus: Record<string, number>; lateCount; late: Array<{ id; folio; status; patient: string | null; promisedOn; daysLate }>; readyCount; averageDaysToReady: number | null }` (órdenes creadas en el rango).
- `GET /reports/reservations` → `{ from; to; created; confirmed; sold; expired; rejected; cancelled; pending; soldRate }` (`soldRate` en porcentaje, 1 decimal; apartados creados en el rango).
- `GET /reports/inventory?branchId=` (sin fechas) → `{ items: Array<{ branchId; branch: string | null; pieces; reserved; valueAtPrice; valueAtCost }>; totals: { pieces; reserved; valueAtPrice; valueAtCost } }`. Solo productos activos con control de existencias.
