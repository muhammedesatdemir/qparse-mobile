import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DialogProvider } from '../src/components/AppDialog';
import { LocaleProvider } from '../src/i18n/LocaleProvider';
import { colors } from '../src/theme/tokens';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <DialogProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
        </DialogProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}
