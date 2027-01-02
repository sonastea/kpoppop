#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2d80778ef8a2a2bde4a100d06d05c6a2499012cc2a7fda12ce0493bb9938d881/contract';
import startContract from '../../snapshots/2d80778ef8a2a2bde4a100d06d05c6a2499012cc2a7fda12ce0493bb9938d881/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a3fe3cf4ac7306f71113e90ced4cd6e70ae6476169316f3cc5446d9319ac5a6e/contract';
import endContract from '../../snapshots/a3fe3cf4ac7306f71113e90ced4cd6e70ae6476169316f3cc5446d9319ac5a6e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'kpoppop',
        table: 'Message',
        column: col('clientId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'Message',
        index: 'Message_userId_clientId_key',
        columns: ['userId', 'clientId'],
        extras: { unique: true },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
