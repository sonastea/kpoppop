import 'dotenv/config';
import {
  defineConfig,
  postgres17,
  postgresDriver,
  prisma7Schema,
} from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema('prisma/schema.prisma', {
      requiredCapabilities: [...postgres17, ...postgresDriver],
    }),
    output: 'src/prisma',
    db: {
      // Not `env()`, as emitting the contract works without a database
      connection: process.env.DATABASE_URL,
    },
  }),
});
