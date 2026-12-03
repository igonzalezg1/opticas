import type { TryOnImage } from '../media/media.service';
import type { Product, ProductKind } from './product.entity';

/** Lo único que se puede probar con la cámara. */
export const TRY_ON_KINDS: ProductKind[] = ['frame', 'sunglasses'];

export interface ProductTryOn {
  /** Hay foto de frente válida: el producto se puede probar. */
  ready: boolean;
  front: TryOnImage | null;
  side: TryOnImage | null;
  frameWidthMm: number | null;
}

export function productTryOn(
  product: Product,
  images: Map<string, TryOnImage>,
): ProductTryOn {
  const front = images.get(product.tryOnFrontImageId ?? '') ?? null;
  return {
    ready: !!front && TRY_ON_KINDS.includes(product.kind),
    front,
    side: images.get(product.tryOnSideImageId ?? '') ?? null,
    frameWidthMm: product.frameWidthMm,
  };
}

export const tryOnImageIds = (products: Product[]): (string | null)[] =>
  products.flatMap((product) => [
    product.tryOnFrontImageId,
    product.tryOnSideImageId,
  ]);
