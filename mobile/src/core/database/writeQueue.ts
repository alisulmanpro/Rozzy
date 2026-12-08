/**
 * One write at a time (Task 6, bug B13).
 *
 * expo-sqlite's `withTransactionAsync` is not exclusive: while one screen's transaction
 * is waiting on an `await`, another screen's query can run inside it on the same
 * connection. `withExclusiveTransactionAsync` opens a second connection, where
 * foreign keys are OFF unless set again. So every write in the app goes through
 * this queue: a write starts only after the one before it has committed or rolled back.
 *
 * Never call `writeTransaction` or `enqueueWrite` from inside a queued task:
 * the inner task would wait for the outer one forever.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

let tail: Promise<unknown> = Promise.resolve();

export function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task);
  // the next write waits for this one, whether it worked or not
  tail = run.catch(() => undefined);
  return run;
}

/** A transaction that no other write can enter. Returns what `task` returns. */
export function writeTransaction<T>(
  db: Pick<SQLiteDatabase, 'withTransactionAsync'>,
  task: () => Promise<T>,
): Promise<T> {
  return enqueueWrite(async () => {
    let result: T | undefined;
    await db.withTransactionAsync(async () => {
      result = await task();
    });
    return result as T;
  });
}

/** Turns a search box text into a LIKE pattern: "50%" finds "50%", not everything. Use with ESCAPE '\'. */
export function likeContains(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
