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
