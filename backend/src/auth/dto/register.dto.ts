import {
  Equals,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { MEXICO_STATE_CODES } from '../../common/mexico';

export enum RegisterMode {
  /** Abre un óptica nuevo y queda como su administrador. */
  CreateOptica = 'create_optica',
  /** Se une a una óptica con su código; el administrador debe aprobarlo. */
  JoinOptica = 'join_optica',
  /** Cliente final del portal: no pertenece a ninguna óptica. */
  Customer = 'customer',
}

export class RegisterDto {
  @IsIn(Object.values(RegisterMode))
  mode: RegisterMode;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsEmail()
  @MaxLength(120)
  email: string;

  /** bcrypt solo considera los primeros 72 bytes. */
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  password: string;

  @ValidateIf((dto: RegisterDto) => dto.mode === RegisterMode.CreateOptica)
  @IsString()
  @MinLength(2, { message: 'Escribe el nombre de tu óptica' })
  @MaxLength(120)
  opticaName?: string;

  @ValidateIf((dto: RegisterDto) => dto.mode === RegisterMode.JoinOptica)
  @IsString()
  @MinLength(4, { message: 'Escribe el código de tu óptica' })
  @MaxLength(12)
  opticaCode?: string;

  /** Sucursal donde va a trabajar; debe ser una sucursal activa de esa óptica. */
  @ValidateIf((dto: RegisterDto) => dto.mode === RegisterMode.JoinOptica)
  @IsInt({ message: 'Elige tu sucursal' })
  branchId?: number;

  /** Obligatorio para clientes: 10 dígitos. */
  @ValidateIf((dto: RegisterDto) => dto.mode === RegisterMode.Customer)
  @IsString()
  @MaxLength(20)
  phone?: string;

  /** Estado y ciudad de la primera sucursal; se pueden completar después. */
  @IsOptional()
  @IsIn(MEXICO_STATE_CODES)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  /** Sin aceptar los Términos y el Aviso de Privacidad no se crea la cuenta. */
  @Equals(true, {
    message:
      'Debes aceptar los Términos y Condiciones y el Aviso de Privacidad',
  })
  acceptTerms: boolean;
}
