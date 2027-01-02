import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { execFile } from 'child_process';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { promisify } from 'util';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    /** The file with a database that has every migration. */
    database: string;
  }
}

/** Migrates a database once, instead of for every app. */
export default async (project: TestProject) => {
  const database = new PGlite();
  const server = new PGLiteSocketServer({ db: database, port: 0, maxConnections: 10 });
  await server.start();
  const url = `postgresql://postgres@${server.getServerConn()}/postgres`;
  const args = ['prisma', 'db', 'migrate', '--no-advance-ref', '--db', url];
  await promisify(execFile)('npx', args);
  await server.stop();

  const directory = await mkdtemp(path.join(tmpdir(), 'kpoppop-'));
  const file = path.join(directory, 'database.tar');
  const dump = await database.dumpDataDir('none');
  await writeFile(file, Buffer.from(await dump.arrayBuffer()));
  await database.close();
  project.provide('database', file);
  return () => rm(directory, { recursive: true });
};
