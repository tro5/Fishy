import { StyleSheet, Switch, View } from 'react-native';

import type { CustomFieldDef } from '@/db/types';
import { useColors } from '@/theme';

import { NumberField } from './NumberField';
import { Chip, Label, TextField } from './ui';

export function CustomFieldInput({
  field,
  value,
  onChange,
}: {
  field: CustomFieldDef;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const c = useColors();

  switch (field.type) {
    case 'number':
      return (
        <NumberField
          label={field.name}
          value={value == null || value === '' ? null : Number(value)}
          onChange={(n) => onChange(n == null ? null : String(n))}
          suffix={field.unit ?? undefined}
          allowNegative
        />
      );
    case 'boolean':
      return (
        <View style={styles.switchRow}>
          <Label>{field.name}</Label>
          <Switch
            value={value === 'true'}
            onValueChange={(v) => onChange(v ? 'true' : 'false')}
            trackColor={{ true: c.accent }}
          />
        </View>
      );
    case 'choice':
      return (
        <View style={{ gap: 6 }}>
          <Label>{field.name}</Label>
          <View style={styles.chips}>
            {field.options.map((o) => (
              <Chip
                key={o}
                label={o}
                selected={value === o}
                onPress={() => onChange(value === o ? null : o)}
              />
            ))}
          </View>
        </View>
      );
    case 'text':
    default:
      return (
        <TextField
          label={field.name}
          value={value ?? ''}
          onChangeText={(t) => onChange(t === '' ? null : t)}
          suffix={field.unit ?? undefined}
        />
      );
  }
}

export function formatCustomValue(field: CustomFieldDef, value: string): string {
  if (field.type === 'boolean') return value === 'true' ? 'Yes' : 'No';
  return field.unit ? `${value} ${field.unit}` : value;
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
