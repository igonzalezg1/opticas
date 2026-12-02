import { Share } from 'react-native';

/** Donde la web imprime, la app abre la hoja de compartir con el mismo contenido en texto. */
export async function shareText(message: string, title?: string): Promise<void> {
  try {
    await Share.share(title ? { message, title } : { message });
  } catch {
    // Cerrar la hoja sin compartir no es un error.
  }
}

/** Une líneas de texto; `null` y `false` se omiten y '' deja una línea en blanco. */
export function textBlock(lines: (string | null | undefined | false)[]): string {
  return lines.filter((line): line is string => typeof line === 'string').join('\n');
}
