import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { FiltersProvider } from '@/context/filters';
import { SettingsProvider } from '@/context/settings';
import { migrateDbIfNeeded } from '@/db/migrations';

export const unstable_settings = { anchor: 'index' };

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <SQLiteProvider databaseName="fishy.db" onInit={migrateDbIfNeeded}>
      <SettingsProvider>
        <FiltersProvider>
          <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
            <StatusBar style="auto" />
            <Stack>
              <Stack.Screen name="index" options={{ title: 'Fishing Log' }} />
              <Stack.Screen name="filters" options={{ title: 'Filters', presentation: 'modal' }} />
              <Stack.Screen name="map" options={{ title: 'Spots' }} />
              <Stack.Screen name="stats" options={{ title: 'Stats' }} />
              <Stack.Screen name="pick-location" options={{ title: 'Pick Location' }} />
              <Stack.Screen name="log/new" options={{ title: 'New Log' }} />
              <Stack.Screen name="log/[id]/index" options={{ title: 'Log' }} />
              <Stack.Screen name="log/[id]/edit" options={{ title: 'Edit Log' }} />
              <Stack.Screen
                name="log/[id]/photos"
                options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
              />
              <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
              <Stack.Screen name="settings/gear" options={{ title: 'Gear Lists' }} />
              <Stack.Screen name="settings/fields" options={{ title: 'Custom Fields' }} />
            </Stack>
          </ThemeProvider>
        </FiltersProvider>
      </SettingsProvider>
    </SQLiteProvider>
  );
}
