export interface CatalogEntry {
  key: string;
  description: string;
}

/** Subconjunto del catálogo c_RegimenFiscal del SAT que usan las ópticas y sus clientes. */
export const TAX_REGIMES: CatalogEntry[] = [
  { key: '601', description: 'General de Ley Personas Morales' },
  { key: '603', description: 'Personas Morales con Fines no Lucrativos' },
  {
    key: '605',
    description: 'Sueldos y Salarios e Ingresos Asimilados a Salarios',
  },
  { key: '606', description: 'Arrendamiento' },
  { key: '607', description: 'Régimen de Enajenación o Adquisición de Bienes' },
  { key: '608', description: 'Demás ingresos' },
  {
    key: '610',
    description:
      'Residentes en el Extranjero sin Establecimiento Permanente en México',
  },
  { key: '611', description: 'Ingresos por Dividendos (socios y accionistas)' },
  {
    key: '612',
    description:
      'Personas Físicas con Actividades Empresariales y Profesionales',
  },
  { key: '614', description: 'Ingresos por intereses' },
  {
    key: '615',
    description: 'Régimen de los ingresos por obtención de premios',
  },
  { key: '616', description: 'Sin obligaciones fiscales' },
  {
    key: '620',
    description:
      'Sociedades Cooperativas de Producción que optan por diferir sus ingresos',
  },
  { key: '621', description: 'Incorporación Fiscal' },
  {
    key: '622',
    description: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras',
  },
  { key: '623', description: 'Opcional para Grupos de Sociedades' },
  { key: '624', description: 'Coordinados' },
  {
    key: '625',
    description:
      'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas',
  },
  { key: '626', description: 'Régimen Simplificado de Confianza' },
];

/** Subconjunto del catálogo c_UsoCFDI. */
export const CFDI_USES: CatalogEntry[] = [
  { key: 'G01', description: 'Adquisición de mercancías' },
  { key: 'G02', description: 'Devoluciones, descuentos o bonificaciones' },
  { key: 'G03', description: 'Gastos en general' },
  { key: 'I01', description: 'Construcciones' },
  { key: 'I04', description: 'Equipo de cómputo y accesorios' },
  {
    key: 'D01',
    description: 'Honorarios médicos, dentales y gastos hospitalarios',
  },
  { key: 'D02', description: 'Gastos médicos por incapacidad o discapacidad' },
  { key: 'D07', description: 'Primas por seguros de gastos médicos' },
  { key: 'D10', description: 'Pagos por servicios educativos (colegiaturas)' },
  { key: 'S01', description: 'Sin efectos fiscales' },
  { key: 'CP01', description: 'Pagos' },
];

/** Subconjunto del catálogo c_FormaPago. */
export const PAYMENT_FORMS: CatalogEntry[] = [
  { key: '01', description: 'Efectivo' },
  { key: '02', description: 'Cheque nominativo' },
  { key: '03', description: 'Transferencia electrónica de fondos' },
  { key: '04', description: 'Tarjeta de crédito' },
  { key: '28', description: 'Tarjeta de débito' },
  { key: '99', description: 'Por definir' },
];

export const PAYMENT_METHODS_SAT: CatalogEntry[] = [
  { key: 'PUE', description: 'Pago en una sola exhibición' },
  { key: 'PPD', description: 'Pago en parcialidades o diferido' },
];

export const PAYMENT_FORM_KEYS = PAYMENT_FORMS.map((entry) => entry.key);

export const descriptionOf = (catalog: CatalogEntry[], key: string) =>
  catalog.find((entry) => entry.key === key)?.description ?? null;
