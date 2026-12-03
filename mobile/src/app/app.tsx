import { useEffect, useRef } from 'react';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  NavigationState,
  Theme,
} from '@react-navigation/native';
import { ActivityIndicator, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppRoutes } from './app.routes';
import { AuthProvider, useAuth } from './core/services/auth';
import { InboxProvider } from './core/services/inbox';
import { navigationRef } from './core/services/navigation';
import { onSubscriptionRequired } from './core/services/subscription-gate';
import { useRealtimeConnection } from './core/services/realtime';
import { ToastsProvider, useToasts } from './core/services/toast';
import { statusBarStyle, useThemeMode, useThemeReady } from './core/theme/theme';
import { colors, themed, ThemeMode } from './shared/theme';
import { ToastHost } from './shared/components/toast-host/toast-host';

function navigationTheme(mode: ThemeMode): Theme {
  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.bg,
      card: colors.bg,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };
}

/** Si el API dice que terminó la prueba o el plan, avisa y, si es el dueño, lo lleva a elegir uno. */
function SubscriptionGate() {
  const toasts = useToasts();
  const isOwner = useAuth().user?.role === 'owner';
  useEffect(() => {
    onSubscriptionRequired((message) => {
      toasts.error(message);
      if (
        isOwner &&
        navigationRef.isReady() &&
        navigationRef.getCurrentRoute()?.name !== 'Billing'
      ) {
        navigationRef.navigate('Billing');
      }
    });
    return () => onSubscriptionRequired(null);
  }, [toasts, isOwner]);
  return null;
}

function Shell() {
  const { ready, user } = useAuth();
  useRealtimeConnection(user !== null);
  const themeReady = useThemeReady();
  const mode = useThemeMode();
  const navigationState = useRef<NavigationState | undefined>(undefined);

  // La sesión y el modo se recuperan antes de pintar las pantallas para que ya los conozcan.
  if (!ready || !themeReady) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  // Los estilos se leen al pintar: al cambiar de modo el árbol se monta de nuevo donde estaba.
  return (
    <NavigationContainer
      key={mode}
      ref={navigationRef}
      theme={navigationTheme(mode)}
      initialState={navigationState.current}
      onStateChange={(state) => {
        navigationState.current = state;
      }}
    >
      <StatusBar barStyle={statusBarStyle()} />
      <AppRoutes />
      <SubscriptionGate />
      <ToastHost />
    </NavigationContainer>
  );
}

export function App() {
  return (
    <SafeAreaProvider>
      <ToastsProvider>
        <AuthProvider>
          <InboxProvider>
            <Shell />
          </InboxProvider>
        </AuthProvider>
      </ToastsProvider>
    </SafeAreaProvider>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    splash: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.bg,
    },
  })
);
