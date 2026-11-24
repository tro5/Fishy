import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Label, TextField } from './ui';

type Props = { label: string; value: Date; onChange: (d: Date) => void };

export function DateTimeField(props: Props) {
  if (Platform.OS === 'ios') return <IosDateTime {...props} />;
  if (Platform.OS === 'android') return <AndroidDateTime {...props} />;
  return <WebDateTime {...props} />;
}

function IosDateTime({ label, value, onChange }: Props) {
  return (
    <View style={styles.row}>
      <Label>{label}</Label>
      <DateTimePicker
        value={value}
        mode="datetime"
        display="compact"
        onValueChange={(_, d) => onChange(d)}
      />
    </View>
  );
}

/** Android shows separate date and time dialogs, mounted only while open. */
function AndroidDateTime({ label, value, onChange }: Props) {
  const [open, setOpen] = useState<'date' | 'time' | null>(null);

  const handlePicked = (picked: Date) => {
    const next = new Date(value);
    if (open === 'date') next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
    else next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
    setOpen(null);
    onChange(next);
  };

  return (
    <View style={{ gap: 4 }}>
      <Label>{label}</Label>
      <View style={styles.buttons}>
        <View style={{ flex: 3 }}>
          <Button
            variant="secondary"
            title={value.toLocaleDateString(undefined, { dateStyle: 'medium' })}
            onPress={() => setOpen('date')}
          />
        </View>
        <View style={{ flex: 2 }}>
          <Button
            variant="secondary"
            title={value.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            onPress={() => setOpen('time')}
          />
        </View>
      </View>
      {open && (
        <DateTimePicker
          value={value}
          mode={open}
          presentation="dialog"
          onValueChange={(_, d) => handlePicked(d)}
          onDismiss={() => setOpen(null)}
        />
      )}
    </View>
  );
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toLocalInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Web has no native picker in @expo/ui; accept "YYYY-MM-DD HH:mm" text. */
function WebDateTime({ label, value, onChange }: Props) {
  const [text, setText] = useState(() => toLocalInput(value));
  return (
    <TextField
      label={`${label} (YYYY-MM-DD HH:mm)`}
      value={text}
      onChangeText={(t) => {
        setText(t);
        const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(t.trim());
        if (m) onChange(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttons: { flexDirection: 'row', gap: 8 },
});
