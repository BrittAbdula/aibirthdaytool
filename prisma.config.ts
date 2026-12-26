import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Prisma 7 no longer reads .env files by itself.
config({ quiet: true });

// Only the command-line tool uses this address, and schema changes need the
// direct one. `prisma generate` must also work where neither is set.
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  ...(url ? { datasource: { url } } : {}),
});
