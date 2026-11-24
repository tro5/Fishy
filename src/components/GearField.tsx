import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip, TextField } from './ui';

/**
 * Free-text field with quick-pick chips from the user's saved gear.
 * New values typed here are saved to the gear list when the log is saved.
 */
export function GearField({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  options: string[];
  placeholder?: string;
}) {
  const query = (value ?? '').trim().toLowerCase();
  const exact = options.some((o) => o.toLowerCase() === query);
  // While typing something new, narrow the chips; otherwise show everything.
  const visible = query && !exact ? options.filter((o) => o.toLowerCase().includes(query)) : options;

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        value={value ?? ''}
        onChangeText={(t) => onChange(t === '' ? null : t)}
        placeholder={placeholder}
        autoCapitalize="sentences"
      />
      {visible.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chips}>
          {visible.map((o) => {
            const selected = o.toLowerCase() === query;
            return (
              <Chip key={o} label={o} selected={selected} onPress={() => onChange(selected ? null : o)} />
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  chips: { gap: 6, paddingVertical: 2 },
});
