import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsString, MinLength } from 'class-validator';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { opticaOf, OpticaStaff } from '../common/optica-staff';
import { MediaService } from './media.service';
import { TRY_ON_VIEWS } from './try-on-photo';
import type { TryOnView } from './try-on-photo';

export class UploadImageDto {
  /** La imagen en base64, con o sin el prefijo `data:image/...;base64,`. */
  @IsString()
  @MinLength(32)
  data: string;
}

export class UploadTryOnImageDto extends UploadImageDto {
  @IsIn(TRY_ON_VIEWS)
  view: TryOnView;
}

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @OpticaStaff()
  @Post()
  upload(@CurrentUser() user: AuthUser, @Body() dto: UploadImageDto) {
    return this.media.store(opticaOf(user), dto.data);
  }

  /** Foto de frente o de perfil para el probador virtual; se valida antes de guardarla. */
  @OpticaStaff()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('try-on')
  uploadTryOn(@CurrentUser() user: AuthUser, @Body() dto: UploadTryOnImageDto) {
    return this.media.storeTryOn(opticaOf(user), dto.data, dto.view);
  }

  /** Pública: la usan las etiquetas `<img>` del portal. El id no se puede adivinar. */
  @Get(':id')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async read(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.media.read(id));
  }
}
