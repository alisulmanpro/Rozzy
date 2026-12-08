/** An in-memory copy of the backend rules (backend/app/sync/service.py), so the phone engine can be tested alone. */
import type { SyncApi } from '@/data/sync/engine';
import type { PulledRecord, SyncRecord } from '@/data/sync/records';

const LWW = new Set(['product', 'customer']);

export function createFakeServer() {
  let seq = 0;
  const rows = new Map<string, PulledRecord>();
  const log = { pushCalls: 0, pushedRecords: 0 };
  const api: SyncApi = {
    async push(_token, records: SyncRecord[]) {
      log.pushCalls++;
      log.pushedRecords += records.length;
      let stored = 0;
      let ignored = 0;
      for (const r of records) {
        const key = `${r.entity}:${r.id}`;
        const old = rows.get(key);
        let take = false;
        if (!old) take = true;
        else if (LWW.has(r.entity)) take = r.updated_at > old.updated_at;
        else if (r.entity === 'bill') take = r.data.bill_status === 'cancelled' && old.data.bill_status !== 'cancelled';
        if (take) {
          rows.delete(key);
          rows.set(key, { ...JSON.parse(JSON.stringify(r)), seq: ++seq });
          stored++;
        } else ignored++;
      }
      return { stored, ignored };
    },
    async pull(_token, since, limit) {
      const all = [...rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
      const page = all.slice(0, limit);
      return { records: JSON.parse(JSON.stringify(page)), next: page.length ? page[page.length - 1].seq : since, more: all.length > limit };
    },
  };
  return { api, rows, log };
}
