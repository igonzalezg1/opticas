import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import sharp from 'sharp';
import { In, Repository } from 'typeorm';
import { Image } from './image.entity';

const MAX_SIDE = 1400;
const MAX_BYTES = 10 * 1024 * 1024;

export interface StoredImage {
  id: string;
  url: string;
  width: number;
  height: number;
}

export const imageUrl = (id: string) => `/api/media/${id}`;

@Injectable()
export class MediaService {
  constructor(
    @InjectRepository(Image) private readonly images: Repository<Image>,
  ) {}

  /** Recibe la imagen en base64 (con o sin prefijo `data:`), la reduce y la guarda en WebP. */
  async store(opticaId: number, base64: string): Promise<StoredImage> {
    const raw = Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64');
    if (!raw.length || raw.length > MAX_BYTES) {
      throw new BadRequestException('La imagen debe pesar menos de 10 MB');
    }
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
