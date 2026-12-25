import { INestApplication, Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

/** The adapter ignores the `schema` and `connection_limit` in the URL, so pass them on. */
const createAdapter = (connectionString: string) => {
  const { searchParams } = new URL(connectionString);
  const schema = searchParams.get('schema') ?? undefined;

  return new PrismaPg(
    {
      connectionString,
      max: Number(searchParams.get('connection_limit')) || undefined,
      connectionTimeoutMillis: 10_000,
      // Raw queries don't use the `schema` below
      options: schema && `-c search_path="${schema}"`,
    },
    { schema }
  );
};

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor() {
    super({ adapter: createAdapter(process.env.DATABASE_URL) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async enableShutdownHooks(app: INestApplication): Promise<void> {
    app.enableShutdownHooks();
  }
}
