import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // Not `env()`, as generating the client and running tests work without a database
    url: process.env.DATABASE_URL,
  },
});
