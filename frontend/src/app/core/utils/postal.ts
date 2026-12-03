import { PostalCodeInfo } from '../models/models';

/** Deja solo los dígitos del código postal, cinco como máximo. */
export const cleanPostalCode = (raw: string) => raw.replace(/\D/g, '').slice(0, 5);

export const isPostalCode = (value: string) => /^\d{5}$/.test(value);

interface AddressFields {
  state: string;
  city: string;
  neighborhood: string;
}

/**
 * Lo que el código postal llena solo: estado, municipio y, si solo hay una colonia, la colonia.
 * Una colonia ya escrita se conserva solo si pertenece a ese código.
 */
export function addressFromPostalCode(current: AddressFields, info: PostalCodeInfo): AddressFields {
  return {
    state: info.state || current.state,
    city: info.city,
    neighborhood: info.neighborhoods.includes(current.neighborhood)
      ? current.neighborhood
      : info.neighborhoods.length === 1
        ? info.neighborhoods[0]
        : '',
  };
}
