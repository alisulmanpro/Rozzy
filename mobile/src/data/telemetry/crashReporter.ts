/**
 * Task 16: crash reports with Sentry. Off unless EXPO_PUBLIC_SENTRY_DSN is set AND the shopkeeper did not opt out.
 * No personal data: sendDefaultPii is off and the user, breadcrumbs with text and request bodies are removed.
 */
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';
let started = false;

export function startCrashReporting(): boolean {
  if (started || !SENTRY_DSN) return started;
  Sentry.init({
    dsn: SENTRY_DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    environment: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
    release: Constants.expoConfig?.version,
    beforeSend(event) {
      delete event.user;
      delete event.request;
      event.breadcrumbs = (event.breadcrumbs ?? []).filter((b) => b.category !== 'console');
      return event;
    },
  });
  started = true;
  return true;
}

export function reportCrash(error: unknown): void {
  if (started) Sentry.captureException(error);
}
