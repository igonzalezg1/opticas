import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(120)
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;

  /** "Recuérdame": la sesión dura `JWT_REMEMBER_EXPIRES_IN` en lugar de `JWT_EXPIRES_IN`. */
  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}
