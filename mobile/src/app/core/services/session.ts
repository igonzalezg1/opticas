import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';

// El token va cifrado en el Keychain (iOS) o el Keystore (Android); AsyncStorage es texto plano.
const KEYCHAIN = { service: 'nitido.session' };
// En iOS el Keychain sobrevive a desinstalar la app; esta marca no, y sin ella el token se descarta.
const SAVED_KEY = 'nitido.sessionSaved';
const EMAIL_KEY = 'nitido.lastEmail';

let token: string | null = null;
let expiredListener: (() => void) | null = null;

async function forget(): Promise<void> {
  await AsyncStorage.removeItem(SAVED_KEY);
  await Keychain.resetGenericPassword(KEYCHAIN);
}

export const session = {
  get token(): string | null {
    return token;
  },

  async load(): Promise<string | null> {
    if (!(await AsyncStorage.getItem(SAVED_KEY))) {
      await Keychain.resetGenericPassword(KEYCHAIN);
      return null;
    }
    const saved = await Keychain.getGenericPassword(KEYCHAIN);
    token = saved ? saved.password : null;
    return token;
  },

  /**
   * Con "Recuérdame" el token se guarda en el teléfono y la sesión sigue al volver a abrir la
   * app; sin él vive solo en memoria y al cerrar la app hay que entrar de nuevo.
   */
  async save(value: string, persist: boolean): Promise<void> {
    token = value;
    if (!persist) return forget();
    await Keychain.setGenericPassword('session', value, {
      ...KEYCHAIN,
      // No viaja en respaldos ni a otro teléfono.
      accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.setItem(SAVED_KEY, '1');
  },

  async clear(): Promise<void> {
    token = null;
    await forget();
  },

  /** Correo de la última vez que se marcó "Recuérdame", para llenarlo en el acceso. */
  lastEmail(): Promise<string | null> {
    return AsyncStorage.getItem(EMAIL_KEY);
  },

  async rememberEmail(email: string | null): Promise<void> {
    if (email) await AsyncStorage.setItem(EMAIL_KEY, email);
    else await AsyncStorage.removeItem(EMAIL_KEY);
  },

  onExpired(listener: () => void): void {
    expiredListener = listener;
  },

  /** Lo llama la capa HTTP cuando el API rechaza el token. */
  expire(): void {
    this.clear().catch(() => undefined);
    expiredListener?.();
  },
};
