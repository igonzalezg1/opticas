import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Appearance, StatusBarStyle } from 'react-native';
import { applyPalette, paletteMode, ThemeMode } from '../../shared/theme';

const STORAGE_KEY = 'nitido.theme';
const listeners = new Set<() => void>();

function isMode(value: string | null | undefined): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

function apply(mode: ThemeMode): void {
  applyPalette(mode);
  // El teclado, las alertas y los selectores nativos siguen el mismo modo.
  Appearance.setColorScheme?.(mode);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Cambia entre claro y oscuro y lo recuerda para la próxima vez que se abra la app. */
export function setThemeMode(mode: ThemeMode): void {
  if (mode === paletteMode()) return;
  apply(mode);
  AsyncStorage.setItem(STORAGE_KEY, mode).catch(() => undefined);
}

export function toggleTheme(): void {
  setThemeMode(paletteMode() === 'dark' ? 'light' : 'dark');
}

/** Modo que eligió la persona o, la primera vez, el del teléfono. `true` cuando ya se aplicó. */
export function useThemeReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const device: ThemeMode = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((stored) => apply(isMode(stored) ? stored : device))
      .finally(() => setReady(true));
  }, []);
  return ready;
}

/** Modo activo; el componente se repinta cuando cambia. */
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, paletteMode);
}

/** Estilo de la barra de estado para pantallas con el fondo de la app. */
export function statusBarStyle(): StatusBarStyle {
  return paletteMode() === 'dark' ? 'light-content' : 'dark-content';
}
