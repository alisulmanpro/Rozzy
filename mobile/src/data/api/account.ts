/** Registration and profile on Supabase: who is signed in, their profile, their shop, their photo. */
import type { AccountProfile, CloudShop, ShopLocation } from '@/domain/account';

import { getSupabase } from './supabase';

const BUCKET = 'rozzy-files';
const PHOTO_URL_SECONDS = 60 * 60;

/** `account_id` is Google's stable id, the same one the phone already links its shop to. */
export async function signInWithIdToken(idToken: string, nonce: string) {
  const { data, error } = await getSupabase().auth.signInWithIdToken({ provider: 'google', token: idToken, nonce });
  if (error || !data.user) throw new Error(error?.message ?? 'Google authentication could not be completed.');
  const meta = data.user.user_metadata ?? {};
  const accountId = String(meta.sub ?? meta.provider_id ?? data.user.id);
  return { account_id: accountId, email: data.user.email ?? null, name: (meta.full_name ?? meta.name ?? null) as string | null };
}

/** Signs this phone out of Supabase only (works offline). */
export async function signOutAccount(): Promise<void> {
  await getSupabase().auth.signOut({ scope: 'local' });
}

async function userId(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Dobara Google se sign in karein.');
  return id;
}

export async function getProfile(): Promise<AccountProfile> {
  const id = await userId();
  const supabase = getSupabase();
  const { data, error } = await supabase.from('profiles').select('email, full_name, avatar_url, avatar_path').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  let photoUrl: string | null = data?.avatar_url ?? null;
  if (data?.avatar_path) {
    const signed = await supabase.storage.from(BUCKET).createSignedUrl(data.avatar_path, PHOTO_URL_SECONDS);
    if (signed.data) photoUrl = signed.data.signedUrl;
  }
  return { email: data?.email ?? null, fullName: data?.full_name ?? '', photoUrl };
}

export async function updateFullName(fullName: string): Promise<void> {
  const name = fullName.trim();
  if (!name) throw new Error('Full name is required.');
  const id = await userId();
  const { error } = await getSupabase()
    .from('profiles')
    .upsert({ id, full_name: name.slice(0, 100), updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Uploads into the user's own folder (the bucket policy allows nothing else) and remembers the path. */
export async function updatePhoto(photo: { uri: string; mimeType: string }): Promise<void> {
  const id = await userId();
  const supabase = getSupabase();
  const bytes = await (await fetch(photo.uri)).arrayBuffer();
  const ext = photo.mimeType === 'image/png' ? 'png' : 'jpg';
  const path = `${id}/avatar.${ext}`;
  const upload = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: photo.mimeType, upsert: true });
  if (upload.error) throw new Error(upload.error.message);
  const { error } = await supabase.from('profiles').upsert({ id, avatar_path: path, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function getCloudShop(): Promise<CloudShop | null> {
  const id = await userId();
  const { data, error } = await getSupabase().from('shops').select('id, name, address').eq('owner_id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? null;
}

/** One shop per account: creates it, or updates the fields that are given. */
export async function saveCloudShop(shop: { id?: string; name: string; location?: ShopLocation }): Promise<void> {
  const owner = await userId();
  const now = new Date().toISOString();
  const { error } = await getSupabase()
    .from('shops')
    .upsert(
      {
        ...(shop.id ? { id: shop.id } : {}),
        owner_id: owner,
        name: shop.name.trim(),
        updated_at: now,
        ...(shop.location
          ? {
              latitude: shop.location.latitude,
              longitude: shop.location.longitude,
              accuracy_m: shop.location.accuracyM,
              address: shop.location.address,
              located_at: now,
            }
          : {}),
      },
      { onConflict: 'owner_id' },
    );
  if (error) throw new Error(error.message);
}

/** Removes the photo(s), then the account itself; the profile and shop rows go with it in the database. */
export async function deleteAccount(): Promise<void> {
  const id = await userId();
  const supabase = getSupabase();
  const files = await supabase.storage.from(BUCKET).list(id);
  if (files.error) throw new Error(files.error.message);
  if (files.data.length) {
    const removed = await supabase.storage.from(BUCKET).remove(files.data.map((f) => `${id}/${f.name}`));
    if (removed.error) throw new Error(removed.error.message);
  }
  const { error } = await supabase.rpc('delete_own_account');
  if (error) throw new Error(error.message);
  await supabase.auth.signOut({ scope: 'local' });
}
