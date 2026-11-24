import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Divider, Notice, Screen, Section, Segmented, TextField } from '@/components/ui';
import {
  createCustomField,
  deleteCustomField,
  listCustomFields,
  setCustomFieldArchived,
} from '@/db/customFields';
import type { CustomFieldDef, CustomFieldType } from '@/db/types';
import { useColors } from '@/theme';

const TYPE_OPTIONS: { value: CustomFieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'choice', label: 'Choice' },
  { value: 'boolean', label: 'Yes/No' },
];

const TYPE_LABEL = Object.fromEntries(TYPE_OPTIONS.map((o) => [o.value, o.label])) as Record<
  CustomFieldType,
  string
>;

export default function CustomFieldsScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const [fields, setFields] = useState<CustomFieldDef[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState<CustomFieldType>('text');
  const [options, setOptions] = useState('');
  const [unit, setUnit] = useState('');

  const reload = useCallback(
    () => listCustomFields(db, { includeArchived: true }).then(setFields),
    [db],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const parsedOptions = options
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const canAdd = name.trim() !== '' && (type !== 'choice' || parsedOptions.length >= 2);

  const add = async () => {
    if (!canAdd) return;
    await createCustomField(db, {
      name,
      type,
      options: type === 'choice' ? parsedOptions : [],
      unit: type === 'number' || type === 'text' ? unit : null,
    });
    setName('');
    setOptions('');
    setUnit('');
    await reload();
  };

  const confirmDelete = (f: CustomFieldDef) =>
    Alert.alert(
      `Delete “${f.name}”?`,
      'This permanently removes the field and its value from every log. Archive it instead to hide it but keep past data.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteCustomField(db, f.id);
            await reload();
          },
        },
      ],
    );

  const active = fields.filter((f) => !f.archived);
  const archived = fields.filter((f) => f.archived);

  const renderField = (f: CustomFieldDef, i: number) => (
    <View key={f.id} style={{ gap: 12 }}>
      {i > 0 && <Divider />}
      <View style={styles.row}>
        <View style={{ flexShrink: 1 }}>
          <Text style={[styles.name, { color: c.text }]}>{f.name}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 13 }}>
            {TYPE_LABEL[f.type]}
            {f.unit ? ` · ${f.unit}` : ''}
            {f.type === 'choice' ? ` · ${f.options.join(', ')}` : ''}
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable
            hitSlop={8}
            onPress={async () => {
              await setCustomFieldArchived(db, f.id, !f.archived);
              await reload();
            }}>
            <Text style={{ color: c.accent, fontSize: 15 }}>{f.archived ? 'Restore' : 'Archive'}</Text>
          </Pressable>
          <Pressable hitSlop={8} onPress={() => confirmDelete(f)}>
            <Text style={{ color: c.danger, fontSize: 15 }}>Delete</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <Screen>
      <Section title="New field">
        <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Water clarity" />
        <Segmented options={TYPE_OPTIONS} value={type} onChange={(v) => v && setType(v)} />
        {type === 'choice' && (
          <TextField
            label="Choices (comma-separated)"
            value={options}
            onChangeText={setOptions}
            placeholder="Clear, Stained, Muddy"
          />
        )}
        {(type === 'number' || type === 'text') && (
          <TextField
            label="Unit (optional)"
            value={unit}
            onChangeText={setUnit}
            placeholder={type === 'number' ? 'e.g. in, lb, ft' : ''}
            autoCapitalize="none"
          />
        )}
        <Button title="Add field" onPress={add} disabled={!canAdd} />
      </Section>

      <Section title="Your fields">
        {active.length === 0 ? (
          <Notice>No custom fields yet. They appear in every new and edited log.</Notice>
        ) : (
          active.map(renderField)
        )}
      </Section>

      {archived.length > 0 && (
        <Section title="Archived">
          <Notice>Hidden from new logs. Past values are kept and still shown.</Notice>
          {archived.map(renderField)}
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', gap: 16 },
  name: { fontSize: 16, fontWeight: '500' },
});
