import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ConflictDetail, OperationalState, OperationIn } from '../types/state';

export interface PersistedSnapshot {
  key: 'current';
  state: OperationalState;
  fieldClocks: Record<string, string>;
  lastSeq: number;
  hlc: string;
  updatedAt: string;
}

interface StateSyncDB extends DBSchema {
  snapshot_store: {
    key: string;
    value: PersistedSnapshot;
  };
  outbox_ops: {
    key: string;
    value: OperationIn;
  };
  conflict_queue: {
    key: string;
    value: ConflictDetail;
  };
}

let dbPromise: Promise<IDBPDatabase<StateSyncDB>> | null = null;
let activeDbName = '';

function getDb(dbName: string): Promise<IDBPDatabase<StateSyncDB>> {
  if (!dbPromise || activeDbName !== dbName) {
    activeDbName = dbName;
    dbPromise = openDB<StateSyncDB>(dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('snapshot_store')) {
          db.createObjectStore('snapshot_store', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('outbox_ops')) {
          db.createObjectStore('outbox_ops', { keyPath: 'op_id' });
        }
        if (!db.objectStoreNames.contains('conflict_queue')) {
          db.createObjectStore('conflict_queue', { keyPath: 'op_id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveLocalSnapshot(
  dbName: string,
  payload: Omit<PersistedSnapshot, 'key' | 'updatedAt'>
): Promise<void> {
  const db = await getDb(dbName);
  await db.put('snapshot_store', {
    key: 'current',
    ...payload,
    updatedAt: new Date().toISOString(),
  });
}

export async function loadLocalSnapshot(dbName: string): Promise<PersistedSnapshot | undefined> {
  const db = await getDb(dbName);
  return db.get('snapshot_store', 'current');
}

export async function enqueueOutboxOp(dbName: string, op: OperationIn): Promise<void> {
  const db = await getDb(dbName);
  await db.put('outbox_ops', op);
}

export async function listOutboxOps(dbName: string): Promise<OperationIn[]> {
  const db = await getDb(dbName);
  const all = await db.getAll('outbox_ops');
  return all.sort((a, b) => a.new_hlc.localeCompare(b.new_hlc));
}

export async function removeOutboxOps(dbName: string, opIds: string[]): Promise<void> {
  if (opIds.length === 0) return;
  const db = await getDb(dbName);
  const tx = db.transaction('outbox_ops', 'readwrite');
  for (const id of opIds) {
    await tx.store.delete(id);
  }
  await tx.done;
}

export async function clearOutbox(dbName: string): Promise<void> {
  const db = await getDb(dbName);
  await db.clear('outbox_ops');
}

export async function saveConflicts(dbName: string, conflicts: ConflictDetail[]): Promise<void> {
  if (conflicts.length === 0) return;
  const db = await getDb(dbName);
  const tx = db.transaction('conflict_queue', 'readwrite');
  for (const c of conflicts) {
    await tx.store.put(c);
  }
  await tx.done;
}

export async function listConflicts(dbName: string): Promise<ConflictDetail[]> {
  const db = await getDb(dbName);
  return db.getAll('conflict_queue');
}

export async function removeConflict(dbName: string, opId: string): Promise<void> {
  const db = await getDb(dbName);
  await db.delete('conflict_queue', opId);
}

export async function clearAllLocalData(dbName: string): Promise<void> {
  const db = await getDb(dbName);
  await Promise.all([
    db.clear('snapshot_store'),
    db.clear('outbox_ops'),
    db.clear('conflict_queue'),
  ]);
}