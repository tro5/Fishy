import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { LogForm } from '@/components/LogForm';
import { createLog } from '@/db/logs';
import { emptyDraft, type CustomValues } from '@/db/types';

const NO_CUSTOM_VALUES: CustomValues = {};

export default function NewLogScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [initial] = useState(() => emptyDraft());

  return (
    <LogForm
      isNew
      initialDraft={initial}
      initialCustom={NO_CUSTOM_VALUES}
      onSubmit={async (draft, custom) => {
        const id = await createLog(db, draft, custom);
        router.replace({ pathname: '/log/[id]', params: { id: String(id) } });
      }}
    />
  );
}
