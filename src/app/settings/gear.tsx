import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Divider, Notice, Screen, Section, Segmented, TextField } from '@/components/ui';
import { addGear, deleteGear, listGear } from '@/db/gear';
import { GEAR_KINDS, type GearItem, type GearKind } from '@/db/types';
import { useColors } from '@/theme';

export default function GearScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const [kind, setKind] = useState<GearKind>('lure');
  const [items, setItems] = useState<GearItem[]>([]);
  const [name, setName] = useState('');

  const reload = useCallback(() => listGear(db).then(setItems), [db]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const visible = items.filter((i) => i.kind === kind);
  const meta = GEAR_KINDS.find((k) => k.kind === kind)!;

  const add = async () => {
    await addGear(db, kind, name);
    setName('');
    await reload();
  };

  const remove = (item: GearItem) =>
    Alert.alert(`Remove “${item.name}”?`, 'Existing logs keep their value; it just won’t be suggested.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteGear(db, item.id);
          await reload();
        },
      },
    ]);

  return (
    <Screen>
      <Segmented<GearKind>
        options={GEAR_KINDS.map((k) => ({ value: k.kind, label: k.plural.replace('Fishing s', 'S') }))}
        value={kind}
        onChange={(v) => v && setKind(v)}
      />

      <Section title={`Add ${meta.label.toLowerCase()}`}>
        <TextField
          value={name}
          onChangeText={setName}
          placeholder={`New ${meta.label.toLowerCase()}`}
          onSubmitEditing={add}
          returnKeyType="done"
        />
        <Button title="Add" onPress={add} disabled={!name.trim()} />
      </Section>

      <Section title={meta.plural}>
        {visible.length === 0 ? (
          <Notice>Nothing saved yet. Anything you type into a log is added here automatically.</Notice>
        ) : (
          visible.map((item, i) => (
            <View key={item.id} style={{ gap: 12 }}>
              {i > 0 && <Divider />}
              <View style={styles.row}>
                <Text style={[styles.name, { color: c.text }]}>{item.name}</Text>
                <Pressable onPress={() => remove(item)} hitSlop={10} accessibilityRole="button">
                  <Text style={{ color: c.danger, fontSize: 15 }}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 16, flexShrink: 1 },
});
