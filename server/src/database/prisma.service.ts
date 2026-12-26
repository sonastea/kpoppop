import { Injectable, OnModuleDestroy } from '@nestjs/common';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from '../prisma/contract.d.js';
import contractJson from '../prisma/contract.json';
import { checkTypes } from './check-types';

const contract = contractFromJson<Contract>(contractJson);

/** The client ignores the `connection_limit` in the URL, so pass it on. */
const createClient = (url: string) =>
  postgres({
    contract,
    url,
    middleware: [checkTypes],
    poolOptions: {
      max: Number(new URL(url).searchParams.get('connection_limit')) || 10,
      connectionTimeoutMillis: 10_000,
    },
  });

@Injectable()
export class PrismaService implements OnModuleDestroy {
  /** For raw queries. These have to name the schema, like `"kpoppop"."User"`. */
  readonly db = createClient(process.env.DATABASE_URL!);
  readonly orm = this.db.orm.kpoppop;

  async onModuleDestroy(): Promise<void> {
    await this.db.close();
  }
}
