import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { Response } from 'express';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { opticaOf, OpticaStaff } from '../common/optica-staff';
import { FilesService } from './files.service';

export class UploadFileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  /** El archivo en base64, con o sin el prefijo `data:...;base64,`. */
  @IsString()
  @MinLength(8)
  data: string;
}

@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @OpticaStaff()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  upload(@CurrentUser() user: AuthUser, @Body() dto: UploadFileDto) {
    return this.files.store(opticaOf(user), user.id, dto.name, dto.data);
  }

  /** Dato de salud: solo el personal de la óptica dueña del archivo y nunca en caché. */
  @OpticaStaff()
  @Get(':id')
  async read(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { file, data } = await this.files.read(opticaOf(user), id);
    res.set({
      'Content-Type': file.mime,
      'Content-Disposition': `inline; filename="${encodeURIComponent(file.name)}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(data);
  }
}
