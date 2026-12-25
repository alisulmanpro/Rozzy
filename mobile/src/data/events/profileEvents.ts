/**
 * Sends the waiting profile events to the cloud. Runs right after a change, when the app
 * comes to the front, when the network returns and once a minute (see useEventSync).
 * A sent event is deleted; a failed one stays for the next round. Every send overwrites
 * the same field, so sending an event twice does no harm.
 */
import * as accountApi from '@/data/api/account';
import { getGoogleSession } from '@/data/api/googleSession';
import * as repo from '@/data/repositories/profileRepository';
import type { StoredEvent } from '@/domain/account';

const listeners = new Set<() => void>();
let running: Promise<void> | null = null;
let again = false;
let paused = false;

export function subscribeProfileEvents(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

async function send(event: StoredEvent): Promise<void> {
  if (event.type === 'profile.name') return accountApi.updateFullName(event.payload.fullName);
  if (event.type === 'profile.photo') return accountApi.updatePhoto(event.payload);
  const saved = await accountApi.getCloudShop();
  await accountApi.saveCloudShop({ id: saved?.id ?? event.payload.shopId, name: event.payload.name });
}

async function sendAll(): Promise<void> {
  const accountId = await getGoogleSession();
  if (!accountId) return;
  for (const event of await repo.listEvents(accountId)) {
    if (paused) return;
    try {
      await send(event);
      await repo.removeEvent(event.id);
    } catch (error) {
      await repo.markEventFailed(event.id, error instanceof Error ? error.message : String(error));
    }
    listeners.forEach((l) => l());
  }
}

/** One run at a time; a call during a run makes it go round once more. */
export function flushProfileEvents(): Promise<void> {
  if (paused) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await sendAll();
    } while (again && !paused);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** While an account is being deleted nothing may be sent. Returns the function that resumes. */
export async function pauseProfileEvents(): Promise<() => void> {
  paused = true;
  await running?.catch(() => {});
  return () => {
    paused = false;
  };
}
