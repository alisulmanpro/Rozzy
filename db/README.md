# Database (Supabase Postgres, schema managed with Prisma)

The mobile app uses Supabase Auth and the Supabase client; row level security protects the data.
Prisma is used only for the schema and the migrations.

```bash
cd db
pnpm install
cp .env.example .env   # put your database password in it
pnpm run status        # the init migration is already applied on the "rozzy" project
pnpm run deploy        # applies new migrations
```

To add a change: edit `prisma/schema.prisma`, write the SQL in a new folder
`prisma/migrations/<timestamp>_<name>/migration.sql` (include policies for new tables), then `pnpm run deploy`.
Do not use `prisma migrate dev`: its shadow database has no `auth` or `storage` schema.
