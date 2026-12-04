import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from './core/i18n/use-t';
import { useAuth } from './core/services/auth';
import {
  AppScreen,
  RootStackParamList,
  SECTION_SCREENS,
  TabParamList,
  TabScreenName,
} from './core/services/navigation';
import { sectionsFor } from './core/utils/sections';
import { AccountPage } from './pages/account/account';
import { BillingPage } from './pages/billing/billing';
import { BranchesPage } from './pages/branches/branches';
import { catalogScreens } from './pages/catalog.routes';
import { clinicScreens } from './pages/clinic.routes';
import { ForgotPasswordPage } from './pages/forgot-password/forgot-password';
import { LoginPage } from './pages/login/login';
import { moneyScreens } from './pages/money.routes';
import { MorePage } from './pages/more/more';
import { NotificationsPage } from './pages/notifications/notifications';
import { OpticaProfilePage } from './pages/optica-profile/optica-profile';
import { RegisterPage } from './pages/register/register';
import { StaffPage } from './pages/staff/staff';
import { VerifyEmailPage } from './pages/verify-email/verify-email';
import { Icon } from './shared/components/icon/icon';
import { colors, fonts, radius, themed } from './shared/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const SCREENS: AppScreen[] = [...clinicScreens, ...catalogScreens, ...moneyScreens];

/** Las pantallas de las áreas llegan tipadas por parámetros propios; aquí solo se registran. */
const asScreen = (getComponent: AppScreen['getComponent']) => getComponent as () => ComponentType;

/** Pantallas con barra: solo la flecha para regresar, sobre el fondo de la pantalla. */
const plainHeader = () =>
  ({
    headerShown: true,
    title: '',
    headerStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.text,
    headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 17 },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal',
  } as const);

/** Ícono de la pestaña; la activa va sobre una píldora `accent-soft`. */
function tabIcon(icon: string) {
  return ({ focused, color }: { focused: boolean; color: string }) => (
    <View style={[styles.pill, focused && styles.pillActive]}>
      <Icon name={icon} size={22} color={color} />
    </View>
  );
}

/** La barra inferior: las secciones `tab` del puesto de la persona y «Más». */
function Tabs() {
  const t = useT();
  const { user } = useAuth();
  const tabs = sectionsFor(user?.role).filter((section) => section.tab);
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandText,
        tabBarInactiveTintColor: colors.subtle,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
      }}
    >
      {tabs.map((section) => {
        const name = SECTION_SCREENS[section.label] as TabScreenName;
        const screen = SCREENS.find((item) => item.name === name);
        return screen ? (
          <Tab.Screen
            key={name}
            name={name}
            getComponent={asScreen(screen.getComponent)}
            options={{
              title: t(`nav.panel.${section.label}`),
              tabBarIcon: tabIcon(section.icon),
            }}
          />
        ) : null;
      })}
      <Tab.Screen
        name="More"
        getComponent={() => MorePage}
        options={{ title: t('nav.panel.more'), tabBarIcon: tabIcon('ellipsis-horizontal') }}
      />
    </Tab.Navigator>
  );
}

/**
 * La app es para el personal de las ópticas: sin sesión solo existe el acceso. Al entrar o salir
 * cambia la pila completa, así que no queda historial para regresar al login.
 */
export function AppRoutes() {
  const { user } = useAuth();
  const tabNames = new Set<string>(
    sectionsFor(user?.role)
      .filter((section) => section.tab)
      .map((section) => SECTION_SCREENS[section.label])
  );
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      {user ? (
        <>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen name="Account" getComponent={() => AccountPage} />
          <Stack.Screen name="Billing" getComponent={() => BillingPage} />
          <Stack.Screen name="OpticaProfile" getComponent={() => OpticaProfilePage} />
          <Stack.Screen name="Branches" getComponent={() => BranchesPage} />
          <Stack.Screen name="Staff" getComponent={() => StaffPage} />
          <Stack.Screen name="Notifications" getComponent={() => NotificationsPage} />
          {SCREENS.filter((screen) => !tabNames.has(screen.name)).map((screen) => (
            <Stack.Screen
              key={screen.name}
              name={screen.name}
              getComponent={asScreen(screen.getComponent)}
              options={screen.options}
            />
          ))}
        </>
      ) : (
        <>
          <Stack.Screen
            name="Login"
            getComponent={() => LoginPage}
            // Al cerrar sesión el login aparece desvaneciéndose, no como si se regresara.
            options={{ animationTypeForReplace: 'pop' }}
          />
          <Stack.Screen
            name="ForgotPassword"
            getComponent={() => ForgotPasswordPage}
            options={plainHeader()}
          />
          <Stack.Screen name="Register" getComponent={() => RegisterPage} options={plainHeader()} />
          <Stack.Screen
            name="VerifyEmail"
            getComponent={() => VerifyEmailPage}
            options={plainHeader()}
          />
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    pill: {
      width: 48,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
    },
    pillActive: { backgroundColor: colors.accentSoft },
  })
);
