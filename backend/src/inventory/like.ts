/** Patrón `ILIKE` que busca el texto literal, sin que `%` ni `_` hagan de comodín. */
export const likePattern = (text: string): string =>
  `%${text.trim().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
