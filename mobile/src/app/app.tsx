import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { WelcomePage } from './pages/welcome/welcome';

export function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <WelcomePage />
    </SafeAreaProvider>
  );
}
