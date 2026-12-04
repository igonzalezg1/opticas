import type { Writable } from 'node:stream';
import type { DataSource, QueryRunner } from 'typeorm';
import { csvHeader, csvLine } from './csv';
import { extensionOf } from './file-type';
import { ZipWriter } from './zip-writer';

export interface BinaryColumn {
  column: string;
  /** Carpeta del ZIP donde queda cada archivo, con la llave de su fila como nombre. */
  dir: string;
  suffix?: string;
}

export interface TableExport {
  /** Nombre del CSV dentro del ZIP, sin extensión. */
  file: string;
  table: string;
  /** Condición SQL que deja solo las filas de la cuenta; `$1` es su id. */
  where: string;
  /** Columna que identifica y ordena las filas. */
  key?: string;
  /** Columnas que no salen: secretos e identificadores internos. */
  omit?: string[];
  binaries?: BinaryColumn[];
  /** La tabla guarda firmas como trazo SVG: cada una sale también como imagen en esta carpeta. */
  signaturesDir?: string;
}

const PAGE = 500;
const quoted = (name: string) => `"${name.replace(/"/g, '""')}"`;

interface ColumnInfo {
  column_name: string;
  data_type: string;
}

/**
 * Escribe en `out` un ZIP con un CSV por tabla y los archivos de sus columnas binarias. Lee
 * dentro de una sola transacción de solo lectura para que todo corresponda al mismo instante.
 */
export async function writeExport(
  data: DataSource,
  out: Writable,
  accountId: number,
  tables: TableExport[],
  readme: string,
): Promise<void> {
  const runner = data.createQueryRunner();
  await runner.connect();
  try {
    await runner.query(
      'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
    );
    const zip = new ZipWriter(out);
    await zip.addFile('LEEME.txt', Buffer.from(readme, 'utf8'));
    for (const table of tables) {
      await zip.addStream(`${table.file}.csv`, rows(runner, table, accountId));
      for (const binary of table.binaries ?? []) {
        await addBinaries(zip, runner, table, binary, accountId);
      }
      if (table.signaturesDir) {
        await addSignatures(zip, runner, table, table.signaturesDir, accountId);
      }
    }
    await zip.end();
  } finally {
    await runner.query('ROLLBACK').catch(() => undefined);
    await runner.release();
  }
}

async function* rows(
  runner: QueryRunner,
  table: TableExport,
  accountId: number,
): AsyncGenerator<Buffer> {
  const info = (await runner.query(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1
     ORDER BY ordinal_position`,
    [table.table],
  )) as ColumnInfo[];
  const columns = info
    .filter((column) => column.data_type !== 'bytea')
    .map((column) => column.column_name)
    .filter((name) => !table.omit?.includes(name));
  yield Buffer.from(csvHeader(columns), 'utf8');

  const select = `SELECT ${columns.map(quoted).join(', ')} FROM ${quoted(table.table)}
    WHERE ${table.where} ORDER BY ${quoted(table.key ?? 'id')} LIMIT ${PAGE} OFFSET $2`;
  for (let offset = 0; ; offset += PAGE) {
    const page = (await runner.query(select, [accountId, offset])) as Record<
      string,
      unknown
    >[];
    if (page.length) {
      const lines = page.map((row) =>
        csvLine(columns.map((name) => row[name])),
      );
      yield Buffer.from(lines.join(''), 'utf8');
    }
    if (page.length < PAGE) return;
  }
}

async function keysOf(
  runner: QueryRunner,
  table: TableExport,
  accountId: number,
): Promise<(string | number)[]> {
  const key = quoted(table.key ?? 'id');
  const found = (await runner.query(
    `SELECT ${key} AS key FROM ${quoted(table.table)} WHERE ${table.where} ORDER BY ${key}`,
    [accountId],
  )) as { key: string | number }[];
  return found.map((row) => row.key);
}

async function addBinaries(
  zip: ZipWriter,
  runner: QueryRunner,
  table: TableExport,
  binary: BinaryColumn,
  accountId: number,
): Promise<void> {
  const key = quoted(table.key ?? 'id');
  const select = `SELECT ${quoted(binary.column)} AS data FROM ${quoted(table.table)} WHERE ${key} = $1`;
  for (const id of await keysOf(runner, table, accountId)) {
    const [row] = (await runner.query(select, [id])) as {
      data: Buffer | null;
    }[];
    if (!row?.data?.length) continue;
    await zip.addFile(
      `${binary.dir}/${id}${binary.suffix ?? ''}.${extensionOf(row.data)}`,
      row.data,
    );
  }
}

interface SignatureRow {
  key: string | number;
  signature: string;
  signatureWidth: number;
  signatureHeight: number;
}

async function addSignatures(
  zip: ZipWriter,
  runner: QueryRunner,
  table: TableExport,
  dir: string,
  accountId: number,
): Promise<void> {
  const key = quoted(table.key ?? 'id');
  const select = `SELECT ${key} AS key, "signature", "signatureWidth", "signatureHeight"
    FROM ${quoted(table.table)} WHERE ${table.where} ORDER BY ${key} LIMIT ${PAGE} OFFSET $2`;
  for (let offset = 0; ; offset += PAGE) {
    const page = (await runner.query(select, [
      accountId,
      offset,
    ])) as SignatureRow[];
    for (const row of page) {
      await zip.addFile(
        `${dir}/${row.key}.svg`,
        Buffer.from(signatureSvg(row), 'utf8'),
      );
    }
    if (page.length < PAGE) return;
  }
}

export function signatureSvg(row: Omit<SignatureRow, 'key'>): string {
  const width = Number(row.signatureWidth) || 0;
  const height = Number(row.signatureHeight) || 0;
  const path = row.signature.replace(/[^MLQCZ0-9.,\s-]/g, '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="#fff"/>` +
    `<path d="${path}" fill="none" stroke="#15102b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `</svg>\n`
  );
}
