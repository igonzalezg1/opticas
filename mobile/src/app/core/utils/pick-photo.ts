import {
  Asset,
  ImageLibraryOptions,
  ImagePickerResponse,
  launchCamera,
  launchImageLibrary,
  PhotoQuality,
} from 'react-native-image-picker';
import { t } from '../i18n/i18n';

export interface PickedPhoto {
  /** Para la vista previa. */
  uri: string;
  /** JPEG en base64, sin prefijo `data:`; es lo que recibe el API. */
  base64: string;
}

// 2000 px por lado por defecto: la foto viaja ligera.
const OPTIONS: ImageLibraryOptions = {
  mediaType: 'photo',
  includeBase64: true,
  maxWidth: 2000,
  maxHeight: 2000,
  quality: 0.8,
};

function photosOf(result: ImagePickerResponse): PickedPhoto[] {
  if (result.didCancel) return [];
  if (result.errorCode) {
    throw new Error(
      result.errorCode === 'camera_unavailable'
        ? t('core.photo.cameraUnavailable')
        : result.errorCode === 'permission'
        ? t('core.photo.permission')
        : t('core.photo.unopenable')
    );
  }
  const assets: Asset[] = result.assets ?? [];
  if (!assets.length || assets.some((asset) => !asset.uri || !asset.base64)) {
    throw new Error(t('core.photo.unreadable'));
  }
  return assets.map((asset) => ({ uri: asset.uri as string, base64: asset.base64 as string }));
}

/**
 * Abre la cámara o la galería. Regresa `null` si la persona canceló y lanza un `Error` con un
 * mensaje listo para mostrar si algo falló.
 */
export async function pickPhoto(
  source: 'camera' | 'library',
  /** Tamaño máximo por lado; p. ej. 512 para la foto de perfil de un paciente. */
  maxSize = 2000,
  quality: PhotoQuality = 0.8
): Promise<PickedPhoto | null> {
  const options: ImageLibraryOptions = {
    ...OPTIONS,
    maxWidth: maxSize,
    maxHeight: maxSize,
    quality,
  };
  const result =
    source === 'camera'
      ? await launchCamera({
          ...options,
          cameraType: 'back',
          saveToPhotos: false,
        })
      : await launchImageLibrary({ ...options, selectionLimit: 1 });
  return photosOf(result)[0] ?? null;
}

/** Varias fotos de la galería a la vez (hasta `limit`); arreglo vacío si la persona canceló. */
export async function pickPhotos(
  limit: number,
  maxSize = 2000,
  quality: PhotoQuality = 0.8
): Promise<PickedPhoto[]> {
  const result = await launchImageLibrary({
    ...OPTIONS,
    maxWidth: maxSize,
    maxHeight: maxSize,
    quality,
    selectionLimit: limit,
  });
  return photosOf(result);
}
