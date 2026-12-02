export interface MexicoState {
  code: string;
  name: string;
  timezone: string;
}

/**
 * Los 32 estados con su zona horaria más común. Los municipios con otra zona (p. ej. la
 * frontera norte) se ajustan en la sucursal.
 */
export const MEXICO_STATES: MexicoState[] = [
  { code: 'AGU', name: 'Aguascalientes', timezone: 'America/Mexico_City' },
  { code: 'BCN', name: 'Baja California', timezone: 'America/Tijuana' },
  { code: 'BCS', name: 'Baja California Sur', timezone: 'America/Mazatlan' },
  { code: 'CAM', name: 'Campeche', timezone: 'America/Merida' },
  { code: 'CHP', name: 'Chiapas', timezone: 'America/Mexico_City' },
  { code: 'CHH', name: 'Chihuahua', timezone: 'America/Chihuahua' },
  { code: 'CMX', name: 'Ciudad de México', timezone: 'America/Mexico_City' },
  { code: 'COA', name: 'Coahuila', timezone: 'America/Monterrey' },
  { code: 'COL', name: 'Colima', timezone: 'America/Mexico_City' },
  { code: 'DUR', name: 'Durango', timezone: 'America/Monterrey' },
  { code: 'GUA', name: 'Guanajuato', timezone: 'America/Mexico_City' },
  { code: 'GRO', name: 'Guerrero', timezone: 'America/Mexico_City' },
  { code: 'HID', name: 'Hidalgo', timezone: 'America/Mexico_City' },
  { code: 'JAL', name: 'Jalisco', timezone: 'America/Mexico_City' },
  { code: 'MEX', name: 'Estado de México', timezone: 'America/Mexico_City' },
  { code: 'MIC', name: 'Michoacán', timezone: 'America/Mexico_City' },
  { code: 'MOR', name: 'Morelos', timezone: 'America/Mexico_City' },
  { code: 'NAY', name: 'Nayarit', timezone: 'America/Mazatlan' },
  { code: 'NLE', name: 'Nuevo León', timezone: 'America/Monterrey' },
  { code: 'OAX', name: 'Oaxaca', timezone: 'America/Mexico_City' },
  { code: 'PUE', name: 'Puebla', timezone: 'America/Mexico_City' },
  { code: 'QUE', name: 'Querétaro', timezone: 'America/Mexico_City' },
  { code: 'ROO', name: 'Quintana Roo', timezone: 'America/Cancun' },
  { code: 'SLP', name: 'San Luis Potosí', timezone: 'America/Mexico_City' },
  { code: 'SIN', name: 'Sinaloa', timezone: 'America/Mazatlan' },
  { code: 'SON', name: 'Sonora', timezone: 'America/Hermosillo' },
  { code: 'TAB', name: 'Tabasco', timezone: 'America/Mexico_City' },
  { code: 'TAM', name: 'Tamaulipas', timezone: 'America/Monterrey' },
  { code: 'TLA', name: 'Tlaxcala', timezone: 'America/Mexico_City' },
  { code: 'VER', name: 'Veracruz', timezone: 'America/Mexico_City' },
  { code: 'YUC', name: 'Yucatán', timezone: 'America/Merida' },
  { code: 'ZAC', name: 'Zacatecas', timezone: 'America/Mexico_City' },
];

export const MEXICO_STATE_CODES = MEXICO_STATES.map((state) => state.code);

export const MEXICO_TIMEZONES = [
  ...new Set(MEXICO_STATES.map((state) => state.timezone)),
];

export function timezoneOfState(code: string | null | undefined): string {
  return (
    MEXICO_STATES.find((state) => state.code === code)?.timezone ??
    'America/Mexico_City'
  );
}

/** Deja el teléfono en 10 dígitos (México); `null` si no lo es. */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  const local =
    digits.length === 12 && digits.startsWith('52')
      ? digits.slice(2)
      : digits.length === 13 && digits.startsWith('521')
        ? digits.slice(3)
        : digits;
  return local.length === 10 ? local : null;
}
