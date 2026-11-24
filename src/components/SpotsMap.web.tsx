import { StyleSheet, Text, View } from 'react-native';

import { useColors } from '@/theme';

import type { SpotsMapProps } from './SpotsMap';

/** expo-maps has no web implementation. */
export function SpotsMap(_props: SpotsMapProps) {
  const c = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      <Text style={{ color: c.textSecondary }}>Maps are only available on iOS and Android.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
