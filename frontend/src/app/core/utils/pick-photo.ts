import { t } from '../i18n/i18n';

export interface PickedPhoto {
  /** `data:image/jpeg;base64,…`, para la vista previa. */
  uri: string;
  /** JPEG en base64, sin prefijo `data:`; es lo que recibe el API. */
  base64: string;
}

/**
 * Convierte la foto que eligió la persona (un `<input type="file" accept="image/*">`) a JPEG
 * reducido: 2000 px por lado basta para MediaPipe y la foto viaja ligera. Respeta la
 * orientación EXIF. Lanza un `Error` con un mensaje listo para mostrar si no se pudo leer.
 */
export async function readPhoto(file: File, maxSize = 2000, quality = 0.8): Promise<PickedPhoto> {
  if (!file.type.startsWith('image/')) throw new Error(t('core.photo.notImage'));
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(t('core.photo.unreadableFormat'));
  }
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(t('core.photo.unreadable'));
  // Los PNG con transparencia quedarían con fondo negro al pasar a JPEG.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const uri = canvas.toDataURL('image/jpeg', quality);
  return { uri, base64: uri.slice(uri.indexOf(',') + 1) };
}

/** La foto del `<input type="file">` que disparó el evento, y lo deja listo para elegir otra. */
export function fileFromInput(event: Event): File | null {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;
  input.value = '';
  return file;
}

/** Para mostrar un JPEG que el API manda en base64. */
export const jpegDataUrl = (base64: string) => `data:image/jpeg;base64,${base64}`;
