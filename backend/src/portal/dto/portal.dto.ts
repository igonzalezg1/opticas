import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateReservationDto {
  @IsInt()
  productId: number;

  @IsInt()
  branchId: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;

  @Equals(true, { message: 'Debes aceptar el aviso de privacidad' })
  acceptPrivacy: true;
}

export class MessagesQueryDto {
  /** Solo los mensajes con id mayor a este. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  after?: number;
}

export class SendMessageDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 1000, { message: 'El mensaje debe tener de 1 a 1000 caracteres' })
  body: string;
}

export class PickupAvailabilityQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe ser YYYY-MM-DD' })
  date: string;
}

export class SchedulePickupDto {
  @IsDateString()
  startsAt: string;
}
