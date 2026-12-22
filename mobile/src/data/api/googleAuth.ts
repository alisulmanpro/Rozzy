import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import { DEFAULT_API_URL } from './client';
import { request } from './http';

const accountSchema = z.object({
  verified: z.literal(true),
  account_id: z.string().min(1),
  email: z.string().nullable(),
  name: z.string().nullable(),
});

export type GoogleAccount = z.infer<typeof accountSchema>;

export async function verifyGoogleAccount(
  idToken: string,
): Promise<GoogleAccount> {
  const base = (
    process.env.EXPO_PUBLIC_AUTH_URL ?? DEFAULT_API_URL
  ).replace(/\/+$/, '');

  if (!base.startsWith('https://')) {
    throw new Error('Google authentication requires a secure HTTPS server.');
  }

  const raw = await request({
    url: `${base}/v1/auth/google`,
    method: 'POST',
    body: { id_token: idToken },
    timeoutMs: 15000,
    requestId: randomUUID(),
    retries: 0,
  });

  return accountSchema.parse(raw);
}
