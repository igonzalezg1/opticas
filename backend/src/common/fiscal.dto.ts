import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Datos fiscales de un receptor o emisor de CFDI 4.0. */
export class FiscalDataDto {
  @Matches(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/, {
    message: 'El RFC no tiene un formato válido',
  })
  rfc: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  legalName: string;

  /** Clave del régimen fiscal del SAT, p. ej. `605`, `612`, `626`. */
  @Matches(/^\d{3}$/, {
    message: 'El régimen fiscal es una clave de 3 dígitos',
  })
  taxRegime: string;

  /** Clave de uso del CFDI, p. ej. `D01`, `G03`, `S01`. */
  @Matches(/^[A-Z]{1,2}\d{2}$/, { message: 'El uso del CFDI no es válido' })
  cfdiUse: string;

  @Matches(/^\d{5}$/, { message: 'El código postal tiene 5 dígitos' })
  postalCode: string;
}
