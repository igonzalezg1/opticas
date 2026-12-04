import type { TableExport } from './export-writer';

const OWN = '"opticaId" = $1';
const OF_SALES = '"saleId" IN (SELECT "id" FROM "sales" WHERE "opticaId" = $1)';
const OF_CASH =
  '"cashSessionId" IN (SELECT "id" FROM "cash_sessions" WHERE "opticaId" = $1)';

/** Lo que se lleva una óptica en su copia de datos, en el orden en que aparece en el ZIP. */
export const EXPORT_TABLES: TableExport[] = [
  { file: 'optica', table: 'opticas', where: '"id" = $1', omit: ['joinCode'] },
  { file: 'sucursales', table: 'branches', where: OWN },
  {
    file: 'personal',
    table: 'users',
    where: OWN,
    omit: ['passwordHash', 'sessionVersion', 'failedLogins', 'lockedUntil'],
  },
  { file: 'pacientes', table: 'patients', where: OWN },
  {
    file: 'consentimientos',
    table: 'patient_consents',
    where: OWN,
    signaturesDir: 'firmas',
  },
  { file: 'examenes', table: 'exams', where: OWN },
  { file: 'citas', table: 'appointments', where: OWN },
  { file: 'ventas', table: 'sales', where: OWN },
  { file: 'ventas_conceptos', table: 'sale_items', where: OF_SALES },
  { file: 'pagos', table: 'payments', where: OWN },
  { file: 'ordenes_laboratorio', table: 'lab_orders', where: OWN },
  { file: 'seguimientos', table: 'follow_ups', where: OWN },
  { file: 'productos', table: 'products', where: OWN },
  { file: 'existencias', table: 'stock', where: OWN },
  { file: 'movimientos_inventario', table: 'stock_movements', where: OWN },
  { file: 'cortes_caja', table: 'cash_sessions', where: OWN },
  { file: 'movimientos_caja', table: 'cash_movements', where: OF_CASH },
  { file: 'facturas', table: 'invoices', where: OWN },
  { file: 'apartados', table: 'reservations', where: OWN },
  { file: 'apartados_mensajes', table: 'reservation_messages', where: OWN },
  { file: 'prospectos', table: 'leads', where: OWN },
  { file: 'mensajes_enviados', table: 'messages', where: OWN },
  { file: 'pagos_suscripcion', table: 'billing_charges', where: OWN },
  {
    file: 'archivos',
    table: 'files',
    where: OWN,
    binaries: [{ column: 'data', dir: 'archivos' }],
  },
  {
    file: 'imagenes',
    table: 'images',
    where: OWN,
    binaries: [{ column: 'data', dir: 'imagenes' }],
  },
];

export const exportReadme = (optica: string, date: string) =>
  [
    `Copia de los datos de ${optica} en Nítido`,
    `Generada el ${date}.`,
    '',
    'Cada archivo .csv es una tabla del sistema y se abre con Excel, Numbers o Google Sheets.',
    'Las columnas llevan el nombre que tienen en el sistema; las que terminan en "Id" apuntan',
    'a la columna "id" de otra tabla (por ejemplo, "patientId" es el "id" de pacientes.csv).',
    'Las fechas con hora están en tiempo universal (UTC).',
    '',
    'Carpetas:',
    '  archivos/   recetas y documentos que subió la óptica; el nombre es el "id" de archivos.csv.',
    '  imagenes/   fotos de productos y logotipo; el nombre es el "id" de imagenes.csv.',
    '  firmas/     firma del aviso de privacidad de cada paciente; el nombre es el "id" de',
    '              consentimientos.csv, donde también está el texto que firmó.',
    '',
    'Esta copia contiene datos personales y datos de salud de tus pacientes. Guárdala en un',
    'lugar seguro y no la compartas por medios sin protección.',
    '',
  ].join('\r\n');
