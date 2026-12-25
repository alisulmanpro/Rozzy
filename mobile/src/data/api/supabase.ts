/**
 * The Supabase client: built-in Auth (Google), the profiles/shops tables and the private files bucket.
 * URL and publishable key come from the environment (see .env.example); the key is public by design,
 * row level security decides what a signed-in user can read or change.
 */
import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { sessionStorage } from './sessionStorage';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();
  if (!url || !key) {
    throw new Error('Supabase is not set up: EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY missing (see mobile/.env.example).');
  }
  client = createClient(url, key, {
    auth: { storage: sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return client;
}
