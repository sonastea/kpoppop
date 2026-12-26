import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { REQUESTS } from './requests';
import { VISITOR_NAMES } from './seed';
import { normalize, type Send, startServer } from './server';

// Compares every response, and what it changes in the database, with those of Prisma 7. They were
// recorded with the code of before the upgrade, see scripts/compare-prisma.sh.

const FILE = path.join(import.meta.dirname, 'prisma-7.json');
const RECORDING = process.env.RECORD_ENDPOINTS;

type Result = Awaited<ReturnType<Server['visit']>> & { uploads?: string[] };
type Server = Awaited<ReturnType<typeof startServer>>;
/** The ones that get the same response are together. */
type Recording = Record<string, ({ visitors: string[] } & Result)[]>;

const uploads = vi.hoisted((): string[] => []);
vi.mock('firebase-admin/storage', () => ({
  getStorage: () => ({
    bucket: () => ({
      file: (name: string) => ({
        save: async (content: Buffer, options: object) =>
          uploads.push(`${name} ${content} ${JSON.stringify(options)}`),
      }),
    }),
  }),
}));

const describeSend = ({ method, url, body, files }: Send) =>
  [
    method,
    url,
    body !== undefined && JSON.stringify(body, (_key, value) => value ?? String(value)),
    files?.map(({ field, name, content }) => `${field}=${name}(${content})`).join(' '),
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/(.)\1{99,}/g, (text, character) => `${character}×${text.length}`);

/**
 * The only difference. Prisma 7 updates a field with `{ set: 'a' }` like with `'a'`, also when that
 * came from the body of a request. Now that fails, like everything else that isn't text.
 */
const isPrisma7Syntax = ({ url, body }: Send) =>
  /^\/(meme\/edit|user\/update_profile)/.test(url) && JSON.stringify(body)?.includes('{"set":');

const byVisitor = (results: Recording[string]) =>
  Object.fromEntries(
    results.flatMap(({ visitors, ...result }) => visitors.map((visitor) => [visitor, result]))
  );

const requests = REQUESTS.map((request) => [request].flat()).map((sends) => ({
  name: sends.map(describeSend).join(' → '),
  sends,
}));

let server: Server;
let stopDatabase: (() => Promise<void>) | undefined;
const recording: Recording = RECORDING ? {} : JSON.parse(readFileSync(FILE, 'utf8'));

beforeAll(async () => {
  // A real Postgres, or otherwise the one in memory
  if (process.env.ENDPOINTS_DATABASE_URL) {
    process.env.DATABASE_URL = process.env.ENDPOINTS_DATABASE_URL;
  } else {
    const { createDatabase } = await import('../app');
    ({ stop: stopDatabase } = await createDatabase());
  }
  server = await startServer();
}, 60_000);
afterAll(async () => {
  await server.stop();
  await stopDatabase?.();
  if (!RECORDING) return;
  mkdirSync(path.dirname(RECORDING), { recursive: true });
  writeFileSync(RECORDING, JSON.stringify(recording, null, 1) + '\n');
});

test('Every endpoint is requested, and nothing else was recorded', () => {
  const names = requests.map(({ name }) => name);
  expect(names).toEqual([...new Set(names)]);
  if (!RECORDING) expect(Object.keys(recording).sort()).toEqual(names.toSorted());

  const sends = requests.flatMap(({ sends }) => sends);
  const missing = server.routes.filter(({ matches }) => !sends.some(matches));
  expect(server.routes.length).toBeGreaterThan(40);
  expect(missing.map(({ name }) => name)).toEqual([]);
});

describe('Is the same as with Prisma 7', () => {
  test.each(requests)(
    '$name',
    async ({ name, sends }) => {
      vi.spyOn(console, 'log').mockImplementation(() => {});
      vi.spyOn(console, 'error').mockImplementation(() => {});

      const results: Recording[string] = [];
      for (const visitor of VISITOR_NAMES) {
        const result: Result = await server.visit(visitor, sends);
        if (uploads.length) result.uploads = uploads.splice(0).map(normalize);
        const same = results.find(
          ({ visitors: _visitors, ...other }) => JSON.stringify(other) === JSON.stringify(result)
        );
        if (same) same.visitors.push(visitor);
        else results.push({ visitors: [visitor], ...result });
      }

      if (RECORDING) recording[name] = results;
      else if (sends.some(isPrisma7Syntax))
        for (const { responses, added, removed } of results) {
          expect(responses[0].status).toBeGreaterThanOrEqual(400);
          expect([added, removed]).toEqual([[], []]);
        }
      else expect(byVisitor(results)).toEqual(byVisitor(recording[name]));
    },
    30_000
  );
});
