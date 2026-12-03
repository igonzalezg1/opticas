import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import sharp from 'sharp';
import { EntityManager, In, Repository, SelectQueryBuilder } from 'typeorm';
import type { AuthUser } from '../common/auth';
import { StoredFile } from './stored-file.entity';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_SIDE = 2400;
const ORPHAN_HOURS = 24;

export type FileMime =
  'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';

export interface FileSummary {
  id: string;
  name: string;
  mime: string;
  size: number;
}

export interface FileReference extends FileSummary {
  url: string;
}

export const fileUrl = (id: string) => `/api/files/${id}`;

/** Tipo real del archivo según sus primeros bytes; la extensión o el tipo que declara el cliente no cuentan. */
export function detectMime(bytes: Buffer): FileMime | null {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return 'image/png';
  }
  if (
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/** Quita rutas y caracteres de control para que el nombre sea seguro en un encabezado. */
export function safeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const clean = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"<>:|?*]/g, '')
    .trim()
    .slice(0, 120);
  return clean || 'archivo';
}

const toSummary = (file: StoredFile): FileSummary => ({
  id: file.id,
  name: file.name,
  mime: file.mime,
  size: file.size,
});

@Injectable()
export class FilesService {
  constructor(
    @InjectRepository(StoredFile)
    private readonly files: Repository<StoredFile>,
  ) {}

  async store(
    user: AuthUser,
    name: string,
    base64: string,
  ): Promise<FileSummary> {
    const raw = Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64');
    if (!raw.length) throw new BadRequestException('El archivo está vacío');
    if (raw.length > MAX_FILE_BYTES) {
      throw new BadRequestException({
        message: 'El archivo debe pesar menos de 10 MB',
        code: 'FILE_TOO_LARGE',
      });
    }
    const mime = detectMime(raw);
    if (!mime) {
      throw new BadRequestException({
        message: 'Solo se aceptan archivos PDF, JPG, PNG o WebP',
        code: 'FILE_TYPE_NOT_ALLOWED',
      });
    }
    const data =
      mime === 'application/pdf' ? raw : await this.normalize(raw, mime);
    const saved = await this.files.save(
      this.files.create({
        opticaId: user.opticaId as number,
        uploadedByUserId: user.id,
        branchId: user.branchId,
        name: safeFileName(name),
        mime,
        size: data.length,
        data,
      }),
    );
    return toSummary(saved);
  }

  /** Quien trabaja en una sucursal solo lee lo que subió su sucursal o lo ligado a una venta suya. */
  async read(
    user: AuthUser,
    id: string,
  ): Promise<{ file: StoredFile; data: Buffer }> {
    const file = await this.visibleTo(user, id, this.files, false)
      .addSelect('file.data')
      .getOne();
    if (!file) throw new NotFoundException('Archivo no encontrado');
    return { file, data: file.data };
  }

  /**
   * Lanza 400 si el archivo es de otra óptica o de otra sucursal. Lo que subió quien ve todas
   * las sucursales (sin sucursal) sí se puede ligar desde cualquiera.
   */
  async assertOwned(
    user: AuthUser,
    id: string,
    manager?: EntityManager,
  ): Promise<void> {
    const repository = manager?.getRepository(StoredFile) ?? this.files;
    if (!(await this.visibleTo(user, id, repository, true).getExists())) {
      throw new BadRequestException({
        message: 'El archivo no existe en tu óptica',
        code: 'FILE_NOT_FOUND',
      });
    }
  }

  private visibleTo(
    user: AuthUser,
    id: string,
    repository: Repository<StoredFile>,
    withUnassigned: boolean,
  ): SelectQueryBuilder<StoredFile> {
    const builder = repository
      .createQueryBuilder('file')
      .where('file.id = :id AND file.opticaId = :opticaId', {
        id,
        opticaId: user.opticaId,
      });
    if (user.branchId) {
      builder.andWhere(
        `(file.branchId = :branchId${withUnassigned ? ' OR file.branchId IS NULL' : ''} OR EXISTS (
          SELECT 1 FROM sales s
          WHERE s."prescriptionFileId" = file.id AND s."branchId" = :branchId))`,
        { branchId: user.branchId },
      );
    }
    return builder;
  }

  async references(
    ids: (string | null)[],
  ): Promise<Map<string, FileReference>> {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (!unique.length) return new Map();
    const found = await this.files.findBy({ id: In(unique) });
    return new Map(
      found.map((file) => [
        file.id,
        { ...toSummary(file), url: fileUrl(file.id) },
      ]),
    );
  }

  /** Borra los archivos que llevan más de 24 h sin quedar ligados a una venta. */
  async purgeOrphans(): Promise<void> {
    await this.files.query(
      `DELETE FROM files f
       WHERE f."createdAt" < now() - make_interval(hours => $1)
         AND NOT EXISTS (SELECT 1 FROM sales s WHERE s."prescriptionFileId" = f.id)`,
      [ORPHAN_HOURS],
    );
  }

  private async normalize(raw: Buffer, mime: FileMime): Promise<Buffer> {
    try {
      const image = sharp(raw).rotate().resize(MAX_IMAGE_SIDE, MAX_IMAGE_SIDE, {
        fit: 'inside',
        withoutEnlargement: true,
      });
      if (mime === 'image/png') return await image.png().toBuffer();
      if (mime === 'image/webp')
        return await image.webp({ quality: 90 }).toBuffer();
      return await image.jpeg({ quality: 90 }).toBuffer();
    } catch {
      throw new BadRequestException('No pudimos leer esa imagen');
    }
  }
}
