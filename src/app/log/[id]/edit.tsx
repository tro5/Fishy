import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { LogForm } from '@/components/LogForm';
import { Button, Section } from '@/components/ui';
import { deleteLog, draftFromRecord, getCustomValues, getLog, updateLog } from '@/db/logs';
import { listPhotos } from '@/db/photos';
import type { CustomValues, LogDraft, PhotoDraft } from '@/db/types';
import { deletePhotoFiles } from '@/services/photos';
import { useColors } from '@/theme';

type Loaded = { draft: LogDraft; custom: CustomValues; photos: PhotoDraft[] };

export default function EditLogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const logId = Number(id);
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useColors();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    void (async () => {
      const record = await getLog(db, logId);
      if (!record) return;
      setLoaded({
        draft: draftFromRecord(record),
        custom: await getCustomValues(db, logId),
        photos: await listPhotos(db, logId),
      });
    })();
  }, [db, logId]);

  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const confirmDelete = () =>
    Alert.alert('Delete this log?', 'Its photos will be deleted too. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const photos = await listPhotos(db, logId);
          await deleteLog(db, logId);
          deletePhotoFiles(photos.map((p) => p.file_name));
          router.dismissTo('/');
        },
      },
    ]);

  return (
    <LogForm
      isNew={false}
      initialDraft={loaded.draft}
      initialCustom={loaded.custom}
      initialPhotos={loaded.photos}
      onSubmit={async (draft, custom, photos) => {
        await updateLog(db, logId, draft, custom, photos);
        // Only delete removed files once the database no longer points at them.
        const kept = new Set(photos.map((p) => p.file_name));
        deletePhotoFiles(loaded.photos.map((p) => p.file_name).filter((n) => !kept.has(n)));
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
