import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Supabase dashboard > Connect > "Session pooler" (port 5432). Never commit it: it holds the database password.
  datasource: { url: process.env.DIRECT_URL ?? '' },
});
