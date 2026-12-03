import { IsString, MaxLength, MinLength } from 'class-validator';

export class JoinInfoQueryDto {
  @IsString()
  @MinLength(4, { message: 'Escribe el código de tu óptica' })
  @MaxLength(12)
  code: string;
}
