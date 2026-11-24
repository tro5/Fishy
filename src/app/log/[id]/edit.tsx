import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { LogForm } from '@/components/LogForm';
import { Button, Section } from '@/components/ui';
import { deleteLog, draftFromRecord, getCustomValues, getLog, updateLog } from '@/db/logs';
import type { CustomValues, LogDraft } from '@/db/types';
import { useColors } from '@/theme';

export default function EditLogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const logId = Number(id);
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const [loaded, setLoaded] = useState<{ draft: LogDraft; custom: CustomValues } | null>(null);

  useEffect(() => {
    void (async () => {
      const record = await getLog(db, logId);
      if (!record) return;
      setLoaded({ draft: draftFromRecord(record), custom: await getCustomValues(db, logId) });
    })();
  }, [db, logId]);

  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const confirmDelete = () =>
    Alert.alert('Delete this log?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteLog(db, logId);
          router.dismissTo('/');
        },
      },
    ]);

  return (
    <LogForm
      isNew={false}
      initialDraft={loaded.draft}
      initialCustom={loaded.custom}
      onSubmit={async (draft, custom) => {
        await updateLog(db, logId, draft, custom);
        router.back();
      }}
      footer={
        <Section>
          <Button title="Delete log" variant="danger" onPress={confirmDelete} />
        </Section>
      }
    />
  );
}
