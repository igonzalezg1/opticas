import { fs, open } from 'react-native-blob-util';

const PDF = 'application/pdf';

/** Abre el selector de archivos del sistema y regresa el PDF elegido en base64, o `null` si se canceló. */
export async function pickPdf(): Promise<string | null> {
  const picked = await open.pick(PDF);
  return picked ? fs.readFile(picked, 'base64') : null;
}

/** Guarda el PDF en la caché de la app y lo muestra con el visor del sistema. */
export async function openPdf(name: string, base64: string): Promise<void> {
  const safe = name.replace(/[^\w.-]+/g, '_').replace(/(\.pdf)?$/i, '.pdf');
  const path = `${fs.dirs.CacheDir}/${safe}`;
  await fs.writeFile(path, base64, 'base64');
  await open.file(path, { mime: PDF });
}
