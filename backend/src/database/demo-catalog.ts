import sharp from 'sharp';
import type { EntityManager } from 'typeorm';
import type { Branch } from '../branches/branch.entity';
import {
  Product,
  ProductGender,
  ProductKind,
} from '../inventory/product.entity';
import { Stock } from '../inventory/stock.entity';
import { Image } from '../media/image.entity';
import {
  prepareTryOnPhoto,
  TryOnPhotoError,
  type TryOnView,
} from '../media/try-on-photo';

type Shape =
  | 'round'
  | 'oval'
  | 'square'
  | 'rectangle'
  | 'aviator'
  | 'cateye'
  | 'hexagon'
  | 'browline';

interface DemoProduct {
  sku: string;
  kind: ProductKind;
  name: string;
  brand: string;
  model: string;
  color: string;
  /** Color del armazón en las fotos. */
  hex: string;
  /** Tinte de la mica en lentes de sol. */
  tint?: string;
  shape?: Shape;
  metal?: boolean;
  size?: string;
  material?: string;
  gender?: ProductGender;
  price: number;
  cost: number;
  /** Piezas por sucursal, en el orden de las sucursales. */
  stock: number[];
  description: string;
}

const SHAPE_NAMES: Record<Shape, string> = {
  round: 'Redondo',
  oval: 'Ovalado',
  square: 'Cuadrado',
  rectangle: 'Rectangular',
  aviator: 'Aviador',
  cateye: 'Ojo de gato',
  hexagon: 'Hexagonal',
  browline: 'Media montura',
};

const frame = (
  sku: string,
  name: string,
  brand: string,
  model: string,
  color: string,
  hex: string,
  shape: Shape,
  gender: ProductGender,
  price: number,
  stock: number[],
  extra: Partial<DemoProduct> = {},
): DemoProduct => ({
  sku,
  kind: 'frame',
  name,
  brand,
  model,
  color,
  hex,
  shape,
  gender,
  price,
  cost: Math.round(price * 0.4),
  stock,
  size: '52-18-140',
  material: extra.metal ? 'Metal' : 'Acetato',
  description: `Armazón ${SHAPE_NAMES[shape].toLowerCase()} en ${color.toLowerCase()}. Listo para tu graduación.`,
  ...extra,
});

const sun = (
  sku: string,
  name: string,
  brand: string,
  model: string,
  color: string,
  hex: string,
  tint: string,
  shape: Shape,
  gender: ProductGender,
  price: number,
  stock: number[],
  extra: Partial<DemoProduct> = {},
): DemoProduct => ({
  ...frame(sku, name, brand, model, color, hex, shape, gender, price, stock, {
    size: '56-17-145',
    ...extra,
  }),
  kind: 'sunglasses',
  tint,
  description: `Lente de sol ${SHAPE_NAMES[shape].toLowerCase()} con protección UV400.`,
});

/** Catálogo ficticio: marcas y modelos inventados, solo para mostrar el portal. */
export const DEMO_PRODUCTS: DemoProduct[] = [
  frame(
    'VC-LIS-CAR',
    'Armazón Lisboa',
    'Vista Clara',
    'Lisboa 52',
    'Carey',
    '#8a5a2b',
    'round',
    'unisex',
    1890,
    [4, 2],
  ),
  frame(
    'VC-LIS-NEG',
    'Armazón Lisboa',
    'Vista Clara',
    'Lisboa 52',
    'Negro',
    '#1f1d26',
    'round',
    'unisex',
    1890,
    [3, 3],
  ),
  frame(
    'VC-OSL-NEG',
    'Armazón Oslo',
    'Vista Clara',
    'Oslo 54',
    'Negro mate',
    '#22202b',
    'rectangle',
    'men',
    1690,
    [6, 3],
    { size: '54-17-145' },
  ),
  frame(
    'VC-OSL-AZU',
    'Armazón Oslo',
    'Vista Clara',
    'Oslo 54',
    'Azul marino',
    '#1f3a68',
    'rectangle',
    'men',
    1690,
    [2, 4],
    { size: '54-17-145' },
  ),
  frame(
    'NO-SIE-VIN',
    'Armazón Siena',
    'Nórdica',
    'Siena 50',
    'Vino',
    '#7a1f3d',
    'round',
    'women',
    2190,
    [2, 1],
    { size: '50-19-140' },
  ),
  frame(
    'NO-KIO-DOR',
    'Armazón Kioto',
    'Nórdica',
    'Kioto 51',
    'Dorado',
    '#b8892b',
    'aviator',
    'unisex',
    2490,
    [3, 0],
    { metal: true, size: '51-20-145' },
  ),
  frame(
    'NO-BER-PLA',
    'Armazón Bergen',
    'Nórdica',
    'Bergen 49',
    'Plata',
    '#8d93a3',
    'round',
    'unisex',
    2290,
    [2, 2],
    { metal: true, size: '49-21-145' },
  ),
  frame(
    'NO-MIL-ROS',
    'Armazón Milán',
    'Nórdica',
    'Milán 53',
    'Rosa palo',
    '#c98a8f',
    'cateye',
    'women',
    2390,
    [3, 2],
    { size: '53-17-140' },
  ),
  frame(
    'NO-MIL-NEG',
    'Armazón Milán',
    'Nórdica',
    'Milán 53',
    'Negro',
    '#1f1d26',
    'cateye',
    'women',
    2390,
    [1, 2],
    { size: '53-17-140' },
  ),
  frame(
    'AL-HEX-ORO',
    'Armazón Hexa',
    'Altura',
    'Hexa 50',
    'Oro rosa',
    '#c0876b',
    'hexagon',
    'women',
    2690,
    [2, 1],
    { metal: true, size: '50-20-140' },
  ),
  frame(
    'AL-HEX-NEG',
    'Armazón Hexa',
    'Altura',
    'Hexa 50',
    'Negro',
    '#24222c',
    'hexagon',
    'unisex',
    2690,
    [2, 2],
    { metal: true, size: '50-20-140' },
  ),
  frame(
    'AL-CLU-CAR',
    'Armazón Club',
    'Altura',
    'Club 51',
    'Carey y dorado',
    '#6b4423',
    'browline',
    'men',
    2890,
    [3, 1],
    { size: '51-21-145', material: 'Acetato y metal' },
  ),
  frame(
    'AL-CLU-NEG',
    'Armazón Club',
    'Altura',
    'Club 51',
    'Negro y plata',
    '#1f1d26',
    'browline',
    'unisex',
    2890,
    [2, 3],
    { size: '51-21-145', material: 'Acetato y metal' },
  ),
  frame(
    'AL-TOK-VER',
    'Armazón Tokio',
    'Altura',
    'Tokio 52',
    'Verde olivo',
    '#4d5b3a',
    'square',
    'unisex',
    2090,
    [4, 2],
  ),
  frame(
    'AL-TOK-CRI',
    'Armazón Tokio',
    'Altura',
    'Tokio 52',
    'Cristal',
    '#b9c2cf',
    'square',
    'unisex',
    2090,
    [2, 0],
  ),
  frame(
    'VC-PRA-GRI',
    'Armazón Praga',
    'Vista Clara',
    'Praga 53',
    'Gris humo',
    '#5b6170',
    'oval',
    'women',
    1790,
    [5, 3],
    { size: '53-17-140' },
  ),
  frame(
    'VC-PRA-MOR',
    'Armazón Praga',
    'Vista Clara',
    'Praga 53',
    'Morado',
    '#5a3a8a',
    'oval',
    'women',
    1790,
    [1, 1],
    { size: '53-17-140' },
  ),
  frame(
    'PQ-PIN-AZU',
    'Armazón Pinto',
    'Peques',
    'Pinto 44',
    'Azul',
    '#2a5db0',
    'rectangle',
    'kids',
    1290,
    [5, 2],
    { size: '44-16-125', material: 'TR-90' },
  ),
  frame(
    'PQ-PIN-ROJ',
    'Armazón Pinto',
    'Peques',
    'Pinto 44',
    'Rojo',
    '#c0392b',
    'rectangle',
    'kids',
    1290,
    [3, 3],
    { size: '44-16-125', material: 'TR-90' },
  ),
  frame(
    'PQ-LUN-ROS',
    'Armazón Luna',
    'Peques',
    'Luna 43',
    'Rosa',
    '#d9638f',
    'round',
    'kids',
    1290,
    [4, 1],
    { size: '43-17-125', material: 'TR-90' },
  ),
  sun(
    'VC-COS-NEG',
    'Lente de sol Costa',
    'Vista Clara',
    'Costa 56',
    'Negro',
    '#15131c',
    '#2b2740',
    'square',
    'unisex',
    1590,
    [5, 4],
  ),
  sun(
    'VC-COS-CAR',
    'Lente de sol Costa',
    'Vista Clara',
    'Costa 56',
    'Carey',
    '#7a4e24',
    '#5a3d22',
    'square',
    'unisex',
    1590,
    [3, 2],
  ),
  sun(
    'NO-PIL-PLA',
    'Lente de sol Piloto',
    'Nórdica',
    'Piloto 58',
    'Plata',
    '#8d93a3',
    '#39424f',
    'aviator',
    'unisex',
    1990,
    [1, 3],
    { metal: true, size: '58-14-140' },
  ),
  sun(
    'NO-PIL-DOR',
    'Lente de sol Piloto',
    'Nórdica',
    'Piloto 58',
    'Dorado',
    '#b8892b',
    '#3f5a3a',
    'aviator',
    'unisex',
    1990,
    [4, 2],
    { metal: true, size: '58-14-140' },
  ),
  sun(
    'NO-RIV-NEG',
    'Lente de sol Riviera',
    'Nórdica',
    'Riviera 54',
    'Negro',
    '#1a1820',
    '#2b2740',
    'cateye',
    'women',
    2290,
    [3, 3],
    { size: '54-18-140' },
  ),
  sun(
    'AL-SOL-CAR',
    'Lente de sol Solana',
    'Altura',
    'Solana 51',
    'Carey',
    '#8a5a2b',
    '#6b4a2a',
    'round',
    'unisex',
    2190,
    [2, 2],
    { size: '51-21-145' },
  ),
  sun(
    'AL-HEX-SOL',
    'Lente de sol Hexa',
    'Altura',
    'Hexa Sol 52',
    'Dorado',
    '#b8892b',
    '#6a4a7a',
    'hexagon',
    'women',
    2790,
    [2, 1],
    { metal: true, size: '52-20-140' },
  ),
  {
    sku: 'AC-EST-VIO',
    kind: 'accessory',
    name: 'Estuche rígido',
    brand: 'Vista Clara',
    model: 'Estuche R1',
    color: 'Violeta',
    hex: '#33207a',
    price: 190,
    cost: 60,
    stock: [20, 12],
    description: 'Estuche rígido con paño de microfibra.',
  },
  {
    sku: 'AC-EST-ARE',
    kind: 'accessory',
    name: 'Estuche rígido',
    brand: 'Vista Clara',
    model: 'Estuche R1',
    color: 'Arena',
    hex: '#c9b38c',
    price: 190,
    cost: 60,
    stock: [14, 9],
    description: 'Estuche rígido con paño de microfibra.',
  },
  {
    sku: 'LC-MEN-30',
    kind: 'contact_lens',
    name: 'Lentes de contacto mensuales',
    brand: 'Claris',
    model: 'Mensual 6 pzas',
    color: 'Transparente',
    hex: '#2a7fb8',
    price: 690,
    cost: 380,
    stock: [12, 8],
    description:
      'Caja con 6 lentes de reemplazo mensual. Requiere receta vigente.',
  },
];

const BACKDROPS = ['#f4f1ec', '#eef1f6', '#f3eef4', '#eef4f0'];

function lens(shape: Shape, cx: number, right: boolean): string {
  const cy = 360;
  switch (shape) {
    case 'round':
      return `<circle cx="${cx}" cy="${cy}" r="132"/>`;
    case 'oval':
      return `<ellipse cx="${cx}" cy="${cy}" rx="150" ry="108"/>`;
    case 'square':
      return `<rect x="${cx - 145}" y="${cy - 118}" width="290" height="236" rx="44"/>`;
    case 'rectangle':
    case 'browline':
      return `<rect x="${cx - 155}" y="${cy - 92}" width="310" height="184" rx="${shape === 'browline' ? 70 : 34}"/>`;
    case 'aviator':
      return `<path d="M${cx - 150} ${cy - 100} q150 -36 300 0 q12 196 -150 208 q-162 -12 -150 -208z"/>`;
    case 'hexagon':
      return `<polygon points="${cx - 75},${cy - 128} ${cx + 75},${cy - 128} ${cx + 148},${cy} ${cx + 75},${cy + 128} ${cx - 75},${cy + 128} ${cx - 148},${cy}"/>`;
    case 'cateye': {
      // Dibujada para el lado derecho (esquina alta hacia afuera); el izquierdo se refleja.
      const path = `<path d="M${cx - 140} ${cy - 70} Q${cx} ${cy - 122} ${cx + 172} ${cy - 150} Q${cx + 158} ${cy + 70} ${cx + 10} ${cy + 96} Q${cx - 150} ${cy + 92} ${cx - 140} ${cy - 70}z"/>`;
      return right
        ? path
        : `<g transform="translate(${cx * 2} 0) scale(-1 1)">${path}</g>`;
    }
  }
}

function glassesSvg(product: DemoProduct, variant: number): string {
  const shape = product.shape ?? 'round';
  const stroke = product.metal ? 11 : shape === 'browline' ? 9 : 24;
  const lensFill = product.tint ?? '#dfe7f3';
  const lensOpacity = product.tint ? 0.9 : 0.45;
  const top = shape === 'aviator' ? 262 : shape === 'cateye' ? 250 : 300;
  const brow =
    shape === 'browline'
      ? `<path d="M132 300 q170 -64 330 -8 M538 292 q160 -56 330 8" fill="none" stroke="${product.hex}" stroke-width="40" stroke-linecap="round"/>`
      : '';
  const doubleBridge =
    shape === 'aviator'
      ? `<path d="M452 268 q48 -22 96 0" fill="none" stroke="${product.hex}" stroke-width="${stroke}" stroke-linecap="round"/>`
      : '';
  const glasses = `
  <ellipse cx="500" cy="560" rx="330" ry="22" fill="#15102b" fill-opacity="0.08"/>
  <path d="M148 ${top} l-104 -34 M852 ${top} l104 -34" fill="none" stroke="${product.hex}" stroke-width="${Math.max(stroke - 4, 9)}" stroke-linecap="round"/>
  <g fill="${lensFill}" fill-opacity="${lensOpacity}" stroke="${product.hex}" stroke-width="${stroke}" stroke-linejoin="round">
    ${lens(shape, 300, false)}${lens(shape, 700, true)}
  </g>
  <path d="M446 340 q54 -46 108 0" fill="none" stroke="${product.hex}" stroke-width="${stroke}" stroke-linecap="round"/>
  ${doubleBridge}${brow}
  <g fill="none" stroke="#ffffff" stroke-opacity="${product.tint ? 0.28 : 0.75}" stroke-width="12" stroke-linecap="round">
    <path d="M236 300 l44 -34 M636 300 l44 -34"/>
  </g>`;
  const backdrop = BACKDROPS[variant % BACKDROPS.length];
  const angle = variant === 0 ? 0 : -9;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 750">
  <rect width="1000" height="750" fill="${backdrop}"/>
  <g transform="translate(0 20) rotate(${angle} 500 360)">${glasses}</g>
</svg>`;
}

function boxSvg(product: DemoProduct, variant: number): string {
  const backdrop = BACKDROPS[variant % BACKDROPS.length];
  const body =
    product.kind === 'contact_lens'
      ? `<rect x="300" y="230" width="400" height="290" rx="22" fill="#ffffff" stroke="#d8dde6" stroke-width="6"/>
  <rect x="300" y="230" width="400" height="92" rx="22" fill="${product.hex}"/>
  <circle cx="500" cy="420" r="62" fill="none" stroke="${product.hex}" stroke-width="12"/>
  <circle cx="500" cy="420" r="22" fill="${product.hex}" fill-opacity="0.25"/>`
      : `<rect x="210" y="250" width="580" height="250" rx="125" fill="${product.hex}"/>
  <path d="M210 375 h580" stroke="#ffffff" stroke-opacity="0.3" stroke-width="10"/>
  <rect x="470" y="352" width="60" height="46" rx="10" fill="#ffffff" fill-opacity="0.55"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 750">
  <rect width="1000" height="750" fill="${backdrop}"/>
  <ellipse cx="500" cy="560" rx="300" ry="20" fill="#15102b" fill-opacity="0.08"/>
  ${body}
</svg>`;
}

/** Hasta dónde llega el aro hacia afuera a la altura de la varilla, para pegarle la bisagra. */
const OUTER_EDGE: Record<Shape, number> = {
  round: 182,
  oval: 175,
  square: 155,
  rectangle: 145,
  browline: 145,
  aviator: 150,
  hexagon: 186,
  cateye: 132,
};

// Como las pide el probador: de frente y de perfil, derechas, sin sombra ni brillos y con las
// micas graduadas sin relleno para que queden transparentes.
function tryOnSvg(
  product: DemoProduct,
  view: TryOnView,
  backdrop: string,
): string {
  const shape = product.shape ?? 'round';
  const stroke = product.metal ? 11 : shape === 'browline' ? 9 : 24;
  const top = shape === 'aviator' ? 262 : shape === 'cateye' ? 250 : 300;
  const temple = Math.max(stroke - 4, 9);
  if (view === 'side') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 560">
  <rect width="1000" height="560" fill="${backdrop}"/>
  <rect x="70" y="170" width="${stroke + 14}" height="220" rx="10" fill="${product.hex}"/>
  <path d="M84 232 L760 244 Q862 250 922 372" fill="none" stroke="${product.hex}" stroke-width="${temple + 8}" stroke-linecap="round"/>
</svg>`;
  }
  const edge = OUTER_EDGE[shape];
  const lensFill = product.tint ? `fill="${product.tint}"` : 'fill="none"';
  const brow =
    shape === 'browline'
      ? `<path d="M132 300 q170 -64 330 -8 M538 292 q160 -56 330 8" fill="none" stroke="${product.hex}" stroke-width="40" stroke-linecap="round"/>`
      : '';
  const doubleBridge =
    shape === 'aviator'
      ? `<path d="M452 268 q48 -22 96 0" fill="none" stroke="${product.hex}" stroke-width="${stroke}" stroke-linecap="round"/>`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 720">
  <rect width="1000" height="720" fill="${backdrop}"/>
  <path d="M${edge} ${top} H62 M${1000 - edge} ${top} H938" fill="none" stroke="${product.hex}" stroke-width="${temple + 6}"/>
  <g ${lensFill} stroke="${product.hex}" stroke-width="${stroke}" stroke-linejoin="round">
    ${lens(shape, 300, false)}${lens(shape, 700, true)}
  </g>
  <path d="M446 340 q54 -46 108 0" fill="none" stroke="${product.hex}" stroke-width="${stroke}" stroke-linecap="round"/>
  ${doubleBridge}${brow}
</svg>`;
}

const TRY_ON_BACKDROPS = ['#ffffff', '#2c313c'];

/** El recorte del probador de esa vista, o `null` si el dibujo no pasa la revisión. */
async function tryOnPicture(
  manager: EntityManager,
  opticaId: number,
  product: DemoProduct,
  view: TryOnView,
): Promise<string | null> {
  for (const backdrop of TRY_ON_BACKDROPS) {
    const photo = await sharp(Buffer.from(tryOnSvg(product, view, backdrop)))
      .resize({ width: 1600 })
      .png()
      .toBuffer();
    try {
      const cutout = await prepareTryOnPhoto(photo, view);
      const image = await manager.save(
        manager.create(Image, {
          opticaId,
          data: cutout.data,
          width: cutout.width,
          height: cutout.height,
          kind: view === 'front' ? 'tryon_front' : 'tryon_side',
          meta: cutout.meta,
        }),
      );
      return image.id;
    } catch (error) {
      if (!(error instanceof TryOnPhotoError)) throw error;
    }
  }
  return null;
}

async function tryOnPictures(
  manager: EntityManager,
  opticaId: number,
  product: DemoProduct,
): Promise<Pick<Product, 'tryOnFrontImageId' | 'tryOnSideImageId'>> {
  if (product.kind !== 'frame' && product.kind !== 'sunglasses') {
    return { tryOnFrontImageId: null, tryOnSideImageId: null };
  }
  return {
    tryOnFrontImageId: await tryOnPicture(manager, opticaId, product, 'front'),
    tryOnSideImageId: await tryOnPicture(manager, opticaId, product, 'side'),
  };
}

async function picture(
  manager: EntityManager,
  opticaId: number,
  product: DemoProduct,
  variant: number,
): Promise<string> {
  const isGlasses = product.kind === 'frame' || product.kind === 'sunglasses';
  const svg = isGlasses
    ? glassesSvg(product, variant)
    : boxSvg(product, variant);
  const { data, info } = await sharp(Buffer.from(svg), { density: 110 })
    .webp({ quality: 88 })
    .toBuffer({ resolveWithObject: true });
  const image = await manager.save(
    manager.create(Image, {
      opticaId,
      data,
      width: info.width,
      height: info.height,
    }),
  );
  return image.id;
}

/**
 * Da de alta los productos de demostración que falten (por sku), publicados, con dos fotos,
 * las del probador virtual y existencia en cada sucursal; a los que ya estaban les pone el
 * probador si no lo tienen. Regresa cuántos creó.
 */
export async function seedDemoCatalog(
  manager: EntityManager,
  opticaId: number,
  branches: Branch[],
): Promise<number> {
  let created = 0;
  // El portal muestra primero lo más reciente: se siembra al revés para que abran los armazones.
  for (const [index, item] of [...DEMO_PRODUCTS].reverse().entries()) {
    const existing = await manager.findOneBy(Product, {
      opticaId,
      sku: item.sku,
    });
    if (existing) {
      if (!existing.tryOnFrontImageId) {
        await manager.update(
          Product,
          existing.id,
          await tryOnPictures(manager, opticaId, item),
        );
      }
      continue;
    }
    const product = await manager.save(
      manager.create(Product, {
        opticaId,
        kind: item.kind,
        sku: item.sku,
        name: item.name,
        brand: item.brand,
        model: item.model,
        color: item.color,
        size: item.size ?? null,
        material: item.material ?? null,
        shape: item.shape ? SHAPE_NAMES[item.shape] : null,
        gender: item.gender ?? null,
        description: item.description,
        price: item.price,
        cost: item.cost,
        published: true,
        imageIds: [
          await picture(manager, opticaId, item, 0),
          await picture(manager, opticaId, item, 1 + (index % 3)),
        ],
        ...(await tryOnPictures(manager, opticaId, item)),
      }),
    );
    await manager.save(
      branches.map((branch, position) =>
        manager.create(Stock, {
          opticaId,
          branchId: branch.id,
          productId: product.id,
          quantity: item.stock[position % item.stock.length],
          minQuantity: 2,
        }),
      ),
    );
    created += 1;
  }
  return created;
}
