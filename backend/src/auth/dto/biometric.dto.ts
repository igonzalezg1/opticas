import { IsString, Length, MaxLength, MinLength } from 'class-validator';

export class EnrollDeviceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  deviceName: string;
}

export class DeviceTokenDto {
  /** 32 bytes en base64url. */
  @IsString()
  @Length(43, 43)
  deviceToken: string;
}
