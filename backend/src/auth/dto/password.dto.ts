import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(120)
  email: string;
}

export class ResetPasswordDto {
  @IsEmail()
  @MaxLength(120)
  email: string;

  @Matches(/^\d{6}$/, { message: 'El código son 6 dígitos' })
  code: string;

  /** bcrypt solo considera los primeros 72 bytes. */
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  password: string;
}

export class VerifyEmailDto {
  @IsEmail()
  @MaxLength(120)
  email: string;

  @Matches(/^\d{6}$/, { message: 'El código son 6 dígitos' })
  code: string;

  /** Si al verificar ya puede entrar, la sesión dura como con "Recuérdame". */
  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}
