import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { env } from '../env';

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
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  constructor() {
    super({ adapter: createAdapter(env('DATABASE_URL')) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** Not when the modules are destroyed, requests can still be going on then. */
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
