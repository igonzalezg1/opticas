import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import sharp from 'sharp';
import { In, Repository } from 'typeorm';
import { Image, ImageKind } from './image.entity';
import {
  prepareTryOnPhoto,
  TRY_ON_ISSUE_MESSAGES,
  TryOnPhotoError,
  TryOnView,
} from './try-on-photo';

const MAX_SIDE = 1400;
const MAX_BYTES = 10 * 1024 * 1024;

export interface StoredImage {
  id: string;
  url: string;
  width: number;
  height: number;
}

export interface TryOnImage extends StoredImage {
  view: TryOnView;
  /** Solo de perfil: altura (0 a 1) donde la varilla se une al frente. */
  hingeY: number | null;
}

export const imageUrl = (id: string) => `/api/media/${id}`;

const TRY_ON_KIND: Record<TryOnView, ImageKind> = {
  front: 'tryon_front',
  side: 'tryon_side',
};

function decode(base64: string): Buffer {
  const raw = Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64');
  if (!raw.length || raw.length > MAX_BYTES) {
    throw new BadRequestException('La imagen debe pesar menos de 10 MB');
  }
  return raw;
}

const toTryOnImage = (image: Image, view: TryOnView): TryOnImage => ({
  id: image.id,
  url: imageUrl(image.id),
  width: image.width,
  height: image.height,
  view,
  hingeY: image.meta?.hingeY ?? null,
});

@Injectable()
export class MediaService {
  constructor(
    @InjectRepository(Image) private readonly images: Repository<Image>,
  ) {}

  /** Recibe la imagen en base64 (con o sin prefijo `data:`), la reduce y la guarda en WebP. */
  async store(opticaId: number, base64: string): Promise<StoredImage> {
    const raw = decode(base64);
    let output: { data: Buffer; info: sharp.OutputInfo };
    try {
      output = await sharp(raw)
        .rotate()
        .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw new BadRequestException('No pudimos leer esa imagen');
    }
    const image = await this.images.save(
      this.images.create({
        opticaId,
        data: output.data,
        width: output.info.width,
        height: output.info.height,
      }),
    );
    return {
      id: image.id,
      url: imageUrl(image.id),
      width: image.width,
      height: image.height,
    };
  }

  /**
   * Foto para el probador virtual: se revisa, se le quita el fondo y se recorta al armazón. Si
   * no sirve responde 400 con `code: TRY_ON_PHOTO_REJECTED` y la lista de motivos en `issues`.
   */
  async storeTryOn(
    opticaId: number,
    base64: string,
    view: TryOnView,
  ): Promise<TryOnImage> {
    const raw = decode(base64);
    try {
      const cutout = await prepareTryOnPhoto(raw, view);
      const image = await this.images.save(
        this.images.create({
          opticaId,
          data: cutout.data,
          width: cutout.width,
          height: cutout.height,
          kind: TRY_ON_KIND[view],
          meta: cutout.meta,
        }),
      );
      return toTryOnImage(image, view);
    } catch (error) {
      if (!(error instanceof TryOnPhotoError)) throw error;
      throw new BadRequestException({
        message: error.message,
        code: 'TRY_ON_PHOTO_REJECTED',
        issues: error.issues.map((code) => ({
          code,
          message: TRY_ON_ISSUE_MESSAGES[code],
        })),
      });
    }
  }

  /** Los recortes del probador con esos ids, por id. */
  async tryOnImages(ids: (string | null)[]): Promise<Map<string, TryOnImage>> {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];
    const found = wanted.length
      ? await this.images.findBy({ id: In(wanted) })
      : [];
    return new Map(
      found
        .filter((image) => image.kind !== 'photo')
        .map((image) => [
          image.id,
          toTryOnImage(image, image.kind === 'tryon_side' ? 'side' : 'front'),
        ]),
    );
  }

  /** Lanza 400 si el recorte no existe, es de otra óptica o no es de esa vista. */
  async assertTryOn(
    opticaId: number,
    id: string,
    view: TryOnView,
  ): Promise<void> {
    const owned = await this.images.existsBy({
      id,
      opticaId,
      kind: TRY_ON_KIND[view],
    });
    if (!owned) {
      throw new BadRequestException(
        'La foto del probador no es válida. Súbela de nuevo.',
      );
    }
  }

  async read(id: string): Promise<Buffer> {
    const image = await this.images
      .createQueryBuilder('image')
      .addSelect('image.data')
      .where('image.id = :id', { id })
      .getOne();
    if (!image) throw new NotFoundException('Imagen no encontrada');
    return image.data;
  }

  /** Lanza 400 si alguna imagen no existe o es de otra óptica. */
  async assertOwned(opticaId: number, ids: string[]): Promise<void> {
    if (!ids.length) return;
    const unique = [...new Set(ids)];
    const found = await this.images.countBy({ opticaId, id: In(unique) });
    if (found !== unique.length) {
      throw new BadRequestException('Alguna imagen no pertenece a tu óptica');
    }
  }
}
