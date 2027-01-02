import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { env } from '../env';
import type { Contract, Models } from '../prisma/contract.d';
import contractJson from '../prisma/contract.json';

const createClient = (connectionString: string) => {
  // The client ignores this, as it's something of Prisma 7. So is `schema`, the contract has that.
  const max = Number(new URL(connectionString).searchParams.get('connection_limit'));

  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: connectionString,
    poolOptions: { connectionTimeoutMillis: 10_000, ...(max > 0 && { max }) },
  });
};

type Client = ReturnType<typeof createClient>;
/** The queries of each model, like `User`. */
export type Collections = Client['orm']['kpoppop'];

export type Role = Models.kpoppop_User['role'];

@Injectable()
export class PrismaService implements OnModuleInit, OnApplicationShutdown {
  private readonly client: Client = createClient(env('DATABASE_URL'));

  readonly models: Collections = this.client.orm.kpoppop;
  /** The columns of each table, which say what a query with `sql` returns. */
  readonly tables: Client['sql']['kpoppop'] = this.client.sql.kpoppop;
  /** For what `models` can't do. It needs the schema in front of each table. */
  readonly sql: Client['raw']['sql'] = this.client.raw.sql;
  readonly query: Client['query'] = this.client.query.bind(this.client);

  async onModuleInit(): Promise<void> {
    await this.client.connect();
  }

  /** Not when the modules are destroyed, requests can still be going on then. */
  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }

  /** All or nothing. Only what uses the models that `run` gets is a part of it. */
  transaction<T>(run: (models: Collections) => Promise<T>): Promise<T> {
    return this.client.transaction((tx) => run(tx.orm.kpoppop));
  }
}
