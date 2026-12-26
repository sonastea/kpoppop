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
    // Emitting the contract and running tests work without a database
    db: { connection: process.env.DATABASE_URL },
  }),
});
