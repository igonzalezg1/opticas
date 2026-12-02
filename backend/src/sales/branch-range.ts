import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

/**
 * Filtra `column` entre los días locales `from` y `to` (ambos incluidos) en la zona horaria de la
 * sucursal `branchAlias`, que debe estar unida a la consulta. Usa los parámetros `:from` y `:to`.
 */
export function whereLocalRange<T extends ObjectLiteral>(
  query: SelectQueryBuilder<T>,
  column: string,
  branchAlias: string,
  from?: string,
  to?: string,
): SelectQueryBuilder<T> {
  if (from) {
    query.andWhere(
      `${column} >= (CAST(:from AS date)::timestamp AT TIME ZONE ${branchAlias}."timezone")`,
      { from },
    );
  }
  if (to) {
    query.andWhere(
      `${column} < ((CAST(:to AS date) + 1)::timestamp AT TIME ZONE ${branchAlias}."timezone")`,
      { to },
    );
  }
  return query;
}

export const likePattern = (text: string) =>
  `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
