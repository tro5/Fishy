import { StyleSheet, Text, View } from 'react-native';

import { useColors } from '@/theme';

import type { LocationPickerMapProps } from './LocationPickerMap';

/** expo-maps has no web implementation; enter coordinates in the form instead. */
export function LocationPickerMap(_props: LocationPickerMapProps) {
  const c = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      <Text style={{ color: c.textSecondary, textAlign: 'center', padding: 24 }}>
        Maps are only available on iOS and Android. Enter latitude and longitude in the log form
        instead.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
