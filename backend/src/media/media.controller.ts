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
import { IsString, MinLength } from 'class-validator';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { opticaOf, OpticaStaff } from '../common/optica-staff';
import { MediaService } from './media.service';

export class UploadImageDto {
  /** La imagen en base64, con o sin el prefijo `data:image/...;base64,`. */
  @IsString()
  @MinLength(32)
  data: string;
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
