import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  /** Contraseña nueva; exige `currentPassword`. */
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  password?: string;

  @ValidateIf((dto: UpdateUserDto) => dto.password !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  currentPassword?: string;
}
