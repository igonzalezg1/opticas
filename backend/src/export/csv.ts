const BOM = '﻿';

/** Excel ejecuta como fórmula un texto que empieza así; el apóstrofo lo deja como texto. */
const LOOKS_LIKE_FORMULA = /^[=+@\t\r]|^-(?![\d.])/;

function cell(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) return '';
  else if (value instanceof Date) text = value.toISOString();
  else if (typeof value === 'string') {
    text = LOOKS_LIKE_FORMULA.test(value) ? `'${value}` : value;
  } else if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    text = String(value);
  } else text = JSON.stringify(value) ?? '';
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvLine = (values: unknown[]): string =>
  `${values.map(cell).join(',')}\r\n`;

/** Encabezado con la marca que hace que Excel lo abra como UTF-8. */
export const csvHeader = (columns: string[]): string => BOM + csvLine(columns);
