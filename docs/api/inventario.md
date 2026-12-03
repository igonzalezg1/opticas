# API de inventario

Prefijo `/api`. Todas las rutas piden sesión del personal (`Authorization: Bearer` o la cookie de sesión) y filtran por la óptica del usuario: un id de otra óptica responde `404`. Fechas en ISO 8601 (UTC). Dinero en pesos con IVA incluido.

Quién puede: **todo el personal** (lectura), **solo el dueño** (alta y edición de productos: datos, precios, fotos y publicación), **dueño y vendedor** (entradas, salidas y conteos). El `cost` lo ve solo el dueño.

Errores comunes: `400` validación o sucursal no válida para el usuario, `401` sin sesión, `403` rol sin permiso, `404` no existe o es de otra óptica.

```ts
type ProductKind = 'frame' | 'sunglasses' | 'lens' | 'contact_lens' | 'accessory' | 'service';
type ProductGender = 'women' | 'men' | 'unisex' | 'kids';
type StockMovementType = 'in' | 'out' | 'adjust' | 'transfer_in' | 'transfer_out' | 'sale' | 'return' | 'reserve' | 'release';

interface Page<T> { items: T[]; total: number; page: number; limit: number }

interface StockView {
  branchId: number;
  quantity: number;     // piezas físicas
  reserved: number;     // apartadas desde el portal
  available: number;    // quantity - reserved
  minQuantity: number;  // mínimo para «por resurtir»
}

interface ProductView {
  id: number;
  kind: ProductKind;
  sku: string | null;
  barcode: string | null;
  name: string;
  brand: string | null;
  model: string | null;
  color: string | null;
  size: string | null;      // calibre
  material: string | null;
  shape: string | null;
  gender: ProductGender | null;
  description: string | null;
  price: number;
  cost?: number | null;     // solo si quien pregunta es el dueño
  tracksStock: boolean;
  published: boolean;       // visible en el portal
  active: boolean;
  images: { id: string; url: string }[]; // la primera es la portada
  stock: StockView;         // de la sucursal resuelta
  totalQuantity: number;    // suma de todas las sucursales (quien tiene sucursal, solo la suya)
  totalAvailable: number;
  createdAt: string;
  updatedAt: string;
}

interface ProductDetailView extends ProductView {
  branches: (StockView & { branchName: string; active: boolean })[]; // todas las sucursales (quien tiene sucursal, solo la suya)
}
```

La «sucursal resuelta» es `branchId` si se manda; si no, la del usuario; si no tiene (dueño), la primera activa. Un usuario atado a una sucursal solo puede pedir la suya (`400` si pide otra).

## GET /products

Lista paginada, ordenada por nombre. Query (todos opcionales):

| Param | Tipo | Notas |
| --- | --- | --- |
| `q` | string (80) | busca en nombre, marca, modelo, sku y código de barras |
| `kind` | `ProductKind` | |
| `published` | boolean | |
| `active` | boolean | por omisión solo activos (`true`) |
| `branchId` | number | sucursal para `stock` |
| `lowStock` | boolean | solo con `minQuantity > 0` y `available <= minQuantity` |
| `page`, `limit` | number | `limit` máx. 100, por omisión 20 |

Respuesta: `Page<ProductView>`.

## GET /products/lookup?code=

Producto activo cuyo código de barras o sku es exactamente `code` (para escanear). Query: `code` (obligatorio), `branchId`. Respuesta `ProductView`. `404` si no existe.

## GET /products/:id

Query `branchId` opcional. Respuesta `ProductDetailView`.

## POST /products

Solo el dueño (`403` al resto). Body:

```ts
interface CreateProduct {
  kind: ProductKind;            // obligatorio
  name: string;                 // obligatorio, 2-160
  price: number;                // obligatorio, >= 0, 2 decimales
  cost?: number;
  sku?: string;                 // único por óptica
  barcode?: string;
  brand?: string; model?: string; color?: string; size?: string; material?: string; shape?: string;
  gender?: ProductGender;
  description?: string;
  tracksStock?: boolean;        // por omisión true
  published?: boolean;          // por omisión false
  active?: boolean;             // por omisión true
  imageIds?: string[];          // ids de /media de la misma óptica, máx. 10
  tryOnFrontImageId?: string | null;  // recorte de frente de /media/try-on; null lo quita
  tryOnSideImageId?: string | null;   // recorte de perfil de /media/try-on
  frameWidthMm?: number | null;       // ancho total del frente, 90-180; null = se estima con `size`
  initialStock?: { branchId?: number; quantity: number; minQuantity?: number };
}
```

Respuesta `201` `ProductDetailView`. Errores: `409 SKU_TAKEN`; `400` si algún `imageIds` es de otra óptica, si un recorte del probador no es de la óptica o no es de esa vista, o si manda `initialStock` con `tracksStock: false`; `403` si un no dueño manda `cost`.

## PATCH /products/:id

Solo el dueño (`403` al resto). Mismos campos que el alta sin `initialStock`, todos opcionales. Para publicar o retirar del portal: `{ "published": true }`. Un texto vacío en `sku`, `barcode`, `brand`, `model`, `color`, `size`, `material`, `shape` o `description` lo deja en `null`. Mismos errores que el alta. Respuesta `ProductDetailView`.

## Probador virtual

Un armazón o lente de sol (`kind` `frame` o `sunglasses`) se puede probar con la cámara desde el
portal cuando tiene foto de frente. Las fotos no se suben a `/media`: van a `/media/try-on`, que las
revisa y regresa el recorte sin fondo. El detalle de un producto las trae en `tryOn`:

```ts
interface ProductTryOn {
  ready: boolean;                // tiene foto de frente y es armazón o lente de sol
  front: TryOnImage | null;
  side: TryOnImage | null;       // dibuja las varillas; sin ella solo se ve el frente
  frameWidthMm: number | null;
}

interface TryOnImage {
  id: string; url: string;       // WebP con transparencia, recortado al armazón
  width: number; height: number;
  view: 'front' | 'side';
  hingeY: number | null;         // solo de perfil: altura (0-1) donde la varilla se une al frente
}
```

### POST /media/try-on

Personal de la óptica. Body `{ data: string; view: 'front' | 'side' }`, con `data` en base64 (máx.
10 MB). Respuesta `201` `TryOnImage`. Al recorte se le quita el fondo (los lentes transparentes
quedan transparentes), se endereza si la inclinación es ligera y, de perfil, se voltea para que el
frente quede a la izquierda.

Si la foto no sirve responde `400` con todos los motivos:

```ts
{ code: 'TRY_ON_PHOTO_REJECTED'; message: string; issues: { code: TryOnIssue; message: string }[] }
```

| `TryOnIssue` | Cuándo |
| --- | --- |
| `UNREADABLE` | no es una imagen |
| `TOO_SMALL` | menos de 1000 px por el lado largo o 500 por el corto |
| `BACKGROUND` | el fondo tiene textura, objetos o no es de un solo color |
| `LOW_CONTRAST` | el armazón no se distingue del fondo |
| `CUT_OFF` | el armazón toca alguna orilla |
| `TOO_FAR` | el armazón ocupa menos del 40 % del ancho |
| `TILTED` | de frente, inclinado más de 7° |
| `NOT_FRONTAL` | la foto de frente no es simétrica o no tiene la proporción de un frente |
| `NOT_SIDE` | la foto de perfil es simétrica (es un frente) o no es alargada |
| `BLURRY` | desenfocada |

Los umbrales están en `backend/src/media/try-on-photo.ts`.

## Movimientos de existencias

Dueño y vendedor. Solo para productos con `tracksStock` (`400` si no). `branchId` es opcional y se resuelve como arriba. Todas responden `201` con:

```ts
interface StockResult {
  productId: number; branchId: number;
  quantity: number; reserved: number; available: number; minQuantity: number;
}
```

### POST /inventory/entries
`{ productId: number; branchId?: number; quantity: number /* >= 1 */; note?: string }`

### POST /inventory/exits
Salida o merma. `{ productId; branchId?; quantity /* >= 1 */; note: string /* obligatoria, 3-200 */ }`. `409 OUT_OF_STOCK` si lo disponible (sin contar lo apartado) no alcanza.

### POST /inventory/counts
Conteo físico: deja la existencia en `quantity`. `{ productId; branchId?; quantity /* >= 0 */; minQuantity?: number; note?: string }`. `409` si `quantity` queda por debajo de lo apartado.

### POST /inventory/transfers
Solo el dueño (`403` para el resto). De una sucursal a otra de la misma óptica, en una transacción. `{ productId; fromBranchId; toBranchId; quantity; note?: string }`. `400` si las sucursales son la misma o la de destino está desactivada; `409 OUT_OF_STOCK` sin existencias; `404` si una sucursal es de otra óptica.

```ts
interface TransferResult {
  refId: string;            // el mismo en el movimiento de salida y en el de entrada
  productId: number; quantity: number;
  from: StockResult; to: StockResult;
}
```

## GET /inventory/movements

Bitácora paginada, más reciente primero. Un usuario atado a una sucursal ve solo la suya.

| Param | Tipo | Notas |
| --- | --- | --- |
| `productId` | number | |
| `branchId` | number | |
| `type` | `StockMovementType` | |
| `from`, `to` | `YYYY-MM-DD` | días locales de la sucursal (`branchId` o la resuelta); ambos incluidos |
| `page`, `limit` | number | |

```ts
interface MovementView {
  id: number;
  type: StockMovementType;
  quantity: number;          // con signo; en reserve/release es lo que cambió `reserved`
  note: string | null;
  refType: string | null;    // 'transfer', 'reservation', 'sale'...
  refId: string | null;
  branchId: number;
  product: { id: number; name: string; sku: string | null };
  user: { id: number; name: string } | null;
  createdAt: string;
}
```

Respuesta: `Page<MovementView>`.

## GET /inventory/low-stock

Productos con `minQuantity > 0` y `available <= minQuantity` en la sucursal resuelta. Query: `branchId` opcional. Respuesta: `ProductView[]` (hasta 100), ordenados por nombre.
