/**
 * A list that reloads when its search text or its data changes (Task 8 data versions).
 * Keeps the old rows on screen while the new ones load.
 */
import { useCallback, useEffect, useState } from 'react';

import { useDataVersion, type DataKind } from '@/state/dataVersion';

import { useDebouncedValue } from './useDebouncedValue';

export type ListState<T> = {
  rows: T[];
  loading: boolean;
  error: string;
  reload: () => void;
};

/**
 * `search` is debounced (250 ms, Task 15) so typing "ata" is one query, not three.
 * `limit` is for paged lists: raise it to load the next page (the whole list is read again, which is cheap).
 */
export function useSearchList<T>(
  kind: DataKind,
  typed: string,
  load: (search: string, limit?: number) => Promise<T[]>,
  limit?: number,
): ListState<T> {
  const search = useDebouncedValue(typed, 250);
  const version = useDataVersion(kind);
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;

    load(search, limit)
      .then((next) => {
        if (!active) return;
        setRows(next);
        setError('');
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Data load nahi ho saka.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // load is a service function: stable for the app's life
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, version, retry, limit]);

  const reload = useCallback(() => {
    setLoading(true);
    setRetry((n) => n + 1);
  }, []);

  return { rows, loading, error, reload };
}
