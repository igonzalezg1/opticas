import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  ValidateNested,
  IsUUID,
  Max,
  Min,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FiscalDataDto } from '../../common/fiscal.dto';
import { OPTICA_ROLES, UserRole } from '../../users/user.entity';

export class CreateOpticaDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  /** Primer administrador de la óptica; recibe por correo el código para activar su cuenta. */
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  adminName: string;

  @IsEmail()
  @MaxLength(120)
  adminEmail: string;
}

export class UpdateOpticaDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}

export class CreateStaffDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsEmail()
  @MaxLength(120)
  email: string;

  @IsOptional()
  @IsIn(OPTICA_ROLES)
  role?: UserRole;

  /** Sucursal donde trabaja; obligatoria salvo para el dueño, que ve todas. */
  @IsOptional()
  @IsInt()
  branchId?: number | null;
}

export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(OPTICA_ROLES)
  role?: UserRole;

  @IsOptional()
  @IsInt()
  branchId?: number | null;

  /** Porcentaje de comisión sobre sus ventas. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  commissionRate?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateOpticaProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @IsUUID()
  logoImageId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string | null;

  @IsOptional()
  @IsEmail()
  @MaxLength(120)
  contactEmail?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  website?: string | null;

  /** Datos del emisor para facturar; `null` los borra. */
  @IsOptional()
  @ValidateNested()
  @Type(() => FiscalDataDto)
  fiscal?: FiscalDataDto | null;

  /** Aparecer en el portal público. */
  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(336)
  reservationHours?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxActiveReservations?: number;
}
