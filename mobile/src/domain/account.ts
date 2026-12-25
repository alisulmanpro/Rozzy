export type AccountProfile = {
  email: string | null;
  fullName: string;
  photoUrl: string | null;
};

export type ShopLocation = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  /** Readable address when the phone could find one. */
  address: string | null;
  city: string | null;
};

export type CloudShop = { id: string; name: string; address: string | null };

/** A change made on the phone that the cloud has not received yet. One per type: the last one wins. */
export type ProfileEvent =
  | { type: 'profile.name'; payload: { fullName: string } }
  | { type: 'shop.name'; payload: { shopId: string; name: string } }
  | { type: 'profile.photo'; payload: { uri: string; mimeType: string } };

export type StoredEvent = ProfileEvent & { id: number; accountId: string };

/** What the profile screen shows: always read from the phone. */
export type LocalProfile = AccountProfile & { pending: number };
