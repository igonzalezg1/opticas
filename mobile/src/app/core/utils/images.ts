import { pickPhoto } from './pick-photo';

/**
 * Abre la cámara o la galería y regresa la imagen en base64 para mandarla al API
 * (`api.uploadImage`), o `null` si la persona canceló. Equivale a `readImageFile` de la web.
 */
export async function pickImage(
  source: 'camera' | 'library',
  maxSize = 1600
): Promise<string | null> {
  const photo = await pickPhoto(source, maxSize);
  return photo ? photo.base64 : null;
}
