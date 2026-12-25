-- profiles and shops
CREATE TABLE "profiles" (
  "id" UUID NOT NULL,
  "email" TEXT,
  "full_name" TEXT NOT NULL DEFAULT '',
  "avatar_url" TEXT,
  "avatar_path" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "profiles_full_name_check" CHECK (char_length("full_name") <= 100),
  CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES auth.users ("id") ON DELETE CASCADE
);

CREATE TABLE "shops" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "owner_id" UUID NOT NULL DEFAULT auth.uid(),
  "name" TEXT NOT NULL,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "accuracy_m" DOUBLE PRECISION,
  "address" TEXT,
  "located_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shops_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "shops_name_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 100),
  CONSTRAINT "shops_latitude_check" CHECK ("latitude" BETWEEN -90 AND 90),
  CONSTRAINT "shops_longitude_check" CHECK ("longitude" BETWEEN -180 AND 180),
  CONSTRAINT "shops_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES auth.users ("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "shops_owner_id_key" ON "shops" ("owner_id");

-- row level security: a signed-in user sees and changes only their own rows
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shops" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own profile read" ON "profiles" FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
CREATE POLICY "own profile insert" ON "profiles" FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "own profile update" ON "profiles" FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "own shop read" ON "shops" FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY "own shop insert" ON "shops" FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY "own shop update" ON "shops" FOR UPDATE TO authenticated USING (owner_id = (SELECT auth.uid())) WITH CHECK (owner_id = (SELECT auth.uid()));

-- first Google sign-in creates the profile from what Google sent
CREATE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    new.id,
    new.email,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 100),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Delete Account: a signed-in user deletes only themselves; profile and shop go with it
CREATE FUNCTION public.delete_own_account() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not signed in';
  END IF;
  DELETE FROM auth.users WHERE id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.delete_own_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;

-- private files bucket: each user only inside their own folder
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('rozzy-files', 'rozzy-files', false, 10485760)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "own files read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'rozzy-files' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "own files insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'rozzy-files' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "own files update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'rozzy-files' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'rozzy-files' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "own files delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'rozzy-files' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
