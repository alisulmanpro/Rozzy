/**
 * Task 16: privacy-safe app events, sent in small batches to POST /v1/events.
 * Rules: off when the shopkeeper opted out (Settings), never throws, never blocks a screen,
 * keeps at most MAX_BUFFER events if the server is away.
 */
import type { TelemetryEvent, TelemetryEventName, TelemetryProps } from '@/domain/telemetry';

export interface Telemetry {
  track(name: TelemetryEventName, props?: TelemetryProps): void;
  flush(): Promise<void>;
}

export type TelemetryDeps = {
  enabled: () => Promise<boolean>;
  send: (events: TelemetryEvent[]) => Promise<void>;
  maxBatch?: number;
  maxBuffer?: number;
};

export function createTelemetry({ enabled, send, maxBatch = 20, maxBuffer = 100 }: TelemetryDeps): Telemetry {
  let buffer: TelemetryEvent[] = [];
  let flushing: Promise<void> | null = null;

  const flush = async (): Promise<void> => {
    if (flushing) return flushing;
    flushing = (async () => {
      try {
        if (buffer.length === 0) return;
        if (!(await enabled())) {
          buffer = [];
          return;
        }
        const batch = buffer.slice(0, 50);
        buffer = buffer.slice(batch.length);
        try {
          await send(batch);
        } catch {
          buffer = [...batch, ...buffer].slice(-maxBuffer);   // try again next time
        }
      } finally {
        flushing = null;
      }
    })();
    return flushing;
  };

  return {
    track(name, props) {
      buffer.push(props ? { name, props } : { name });
      if (buffer.length > maxBuffer) buffer = buffer.slice(-maxBuffer);
      if (buffer.length >= maxBatch) void flush();
    },
    flush,
  };
}
