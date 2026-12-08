import { getDatabase } from '@/data/db/database';
import { enqueueWrite } from '@/data/db/writeQueue';

/** Small on/off switches that belong to the phone, not to a shop. */
const TELEMETRY_KEY = 'telemetry_enabled';

/** Default is ON (the events hold no text or personal data), and Settings has an opt-out switch. */
export const TELEMETRY_DEFAULT = true;

export async function getTelemetryEnabled(): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ setting_value: string }>(
    'SELECT setting_value FROM device_settings WHERE setting_key = ?',
    TELEMETRY_KEY,
  );
  return row ? row.setting_value === '1' : TELEMETRY_DEFAULT;
}

export async function setTelemetryEnabled(enabled: boolean): Promise<void> {
  const db = await getDatabase();
  await enqueueWrite(() =>
    db.runAsync(
      'INSERT OR REPLACE INTO device_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)',
      TELEMETRY_KEY,
      enabled ? '1' : '0',
      new Date().toISOString(),
    ),
  );
}

/** Sharing scrubbed voice sentences for retraining the model (Task 17). OFF until the shopkeeper says yes. */
const TRAINING_KEY = 'training_consent';

export async function getTrainingConsent(): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ setting_value: string }>(
    'SELECT setting_value FROM device_settings WHERE setting_key = ?',
    TRAINING_KEY,
  );
  return row?.setting_value === '1';
}

export async function setTrainingConsent(enabled: boolean): Promise<void> {
  const db = await getDatabase();
  await enqueueWrite(() =>
    db.runAsync(
      'INSERT OR REPLACE INTO device_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)',
      TRAINING_KEY,
      enabled ? '1' : '0',
      new Date().toISOString(),
    ),
  );
}
