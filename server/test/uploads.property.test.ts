import { Collection } from '@prisma/orm-postgres/orm-client';
import { Logger } from '@nestjs/common';
import { CRC32C } from '@google-cloud/storage';
import { generateKeyPairSync } from 'crypto';
import * as fc from 'fast-check';
import * as firebase from 'firebase-admin';
import { request as httpRequest } from 'http';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';
import { png } from './images';
import { badReply, createOutside, json, type Reply, within } from './outside';

let app: TestApp;
let outside: Awaited<ReturnType<typeof createOutside>>;

beforeAll(async () => {
  outside = await createOutside();
  vi.stubEnv('PRIVATE_DETECTOR_URL', 'http://detector');
  // Has the library of Firebase talk to this computer. Only its key is made up.
  vi.stubEnv('STORAGE_EMULATOR_HOST', `http://127.0.0.1:${outside.port}/storage`);
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  firebase.initializeApp({
    credential: firebase.cert({ projectId: 'kpoppop', clientEmail: 'a@b.c', privateKey }),
    storageBucket: 'gs://test.kpoppop.com/',
  });
  app = await createApp();
});
beforeEach(async () => {
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  await app.reset();
});
afterAll(async () => {
  await app.close();
  await outside.close();
});

const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 255, 254, 10, 13]);

type Storage = {
  /** Asking for a place to upload to. */
  start?: Reply;
  /** Sending the picture there. */
  upload?: Reply;
  /** Another picture arrived than was sent. */
  isDamaged?: boolean;
  /** What was sent. */
  picture?: Buffer;
};

/** Everything that is in the storage after this. */
const mockServers = (
  detector: Reply,
  { start, upload, isDamaged, picture = PICTURE }: Storage = {}
) => {
  const stored = new Map<string, string>();
  outside.respond(({ host, path, body }) => {
    if (host === 'detector') {
      const isRight =
        path === '/v1/models/private_detector:predict' &&
        JSON.parse(body).instances[0].b64 === picture.toString('base64');
      return isRight ? detector : json({ error: 'Malformed request' }, 400);
    }
    const { searchParams } = new URL(path, 'http://storage');
    const name = searchParams.get('name') ?? searchParams.get('of');
    if (searchParams.has('uploadType')) {
      if (start) return start;
      if (searchParams.get('uploadType') === 'resumable')
        return {
          ...json({}),
          headers: { Location: `http://127.0.0.1:${outside.port}/storage/session?of=${name}` },
        };
    } else if (!searchParams.has('of')) {
      // It removes what was damaged on the way
      stored.delete(path.split('/o/')[1]?.split('?')[0]);
      return { kind: 'reply', status: 204, body: '' };
    }
    if (upload) return upload;
    stored.set(name, body);
    const checksum = new CRC32C();
    checksum.update(isDamaged ? Buffer.from('damaged') : picture);
    return json({ name, crc32c: checksum.toString(), size: `${picture.length}` });
  });
  return stored;
};

const probability = (value: unknown) => json({ predictions: [[value, 0]] });
const FINE = probability(0);

type Upload = { filename?: string; contentType?: string; flagged?: boolean; picture?: Buffer };
const upload = async (
  as: { id: number },
  {
    filename = 'meme.png',
    contentType = 'image/png',
    flagged = false,
    picture = PICTURE,
  }: Upload = {}
) =>
  within(
    5000,
    app
      .send('post', '/meme/submit', { as })
      .field('title', 'Meme')
      .field('url', '')
      .field('flagged', `${flagged}`)
      .attach('file', picture, { filename, contentType })
  );
const feed = async () => (await app.send('post', '/meme/posts', { body: { cursor: 0 } })).body;

describe('The detector', () => {
  type Verdict = 'fine' | 'unsure' | 'explicit';
  const verdict = fc.oneof(
    fc
      .integer({ min: 0, max: 1000 })
      .map((thousandths) => thousandths / 1000)
      .map((value) => ({
        reply: probability(value),
        expected: (value > 0.5 ? 'explicit' : value > 0.25 ? 'unsure' : 'fine') as Verdict,
      })),
    fc
      .constantFrom<unknown>(
        '0',
        '0.1',
        null,
        true,
        false,
        -0.1,
        -1,
        -1e9,
        1.1,
        100,
        [0],
        [],
        {},
        ''
      )
      .map((value) => ({ reply: probability(value), expected: 'unsure' as Verdict })),
    fc
      .constantFrom<unknown>(
        { predictions: [] },
        { predictions: [[]] },
        { predictions: null },
        { predictions: 0 },
        { predictions: { 0: [] } },
        { predictions: { 0: { 0: 0 } } },
        { error: 'Out of memory' }
      )
      .map((body) => ({ reply: json(body), expected: 'unsure' as Verdict })),
    badReply.map((reply) => ({ reply, expected: 'unsure' as Verdict })),
    fc.constantFrom(400, 500, 503).map((status) => ({
      reply: json({ predictions: [[0, 0]] }, status),
      expected: 'unsure' as Verdict,
    }))
  );

  test('Only what it surely says is fine is public before somebody looked at it', async () => {
    await fc.assert(
      fc.asyncProperty(verdict, fc.boolean(), async ({ reply, expected }, flagged) => {
        await app.reset();
        const korra = await app.createUser('korra');
        const stored = mockServers(reply);
        const { status, body } = await upload(korra, { flagged });

        if (expected === 'explicit') {
          expect(status).toBe(422);
          expect(await app.count('Meme')).toBe(0);
          expect(stored.size).toBe(0);
          return;
        }
        const isPublic = expected === 'fine' && !flagged;
        expect(status).toBe(201);
        expect(body.flagged).toBe(!isPublic);
        if (flagged) expect((await app.prisma.models.Meme.first()).active).toBe(false);
        expect(await feed()).toHaveLength(isPublic ? 1 : 0);
        expect((await app.send('get', `/meme/${body.id}`)).body.id).toBe(
          isPublic ? body.id : undefined
        );
      }),
      { numRuns: 200, examples: [[{ reply: probability(-1), expected: 'unsure' }, false]] }
    );
  }, 120_000);

  test.each([
    [0.25, 201, false],
    [0.2500001, 201, true],
    [0.5, 201, true],
    [0.5000001, 422, undefined],
  ])('Draws the line at %f', async (value, status, flagged) => {
    const korra = await app.createUser('korra');
    mockServers(probability(value));
    const response = await upload(korra);
    expect([response.status, response.body.flagged]).toEqual([status, flagged]);
  });

  test('GIFs always wait, without asking it', async () => {
    const korra = await app.createUser('korra');
    mockServers(FINE);
    expect((await upload(korra, { contentType: 'image/gif' })).body.flagged).toBe(true);
    expect(await feed()).toEqual([]);
  });
});

describe('The storage', () => {
  const storage: fc.Arbitrary<Storage> = fc.oneof(
    badReply.map((start) => ({ start })),
    badReply.map((upload) => ({ upload })),
    fc.constant({ isDamaged: true })
  );

  test('Never has a post without its picture, and says when that did not work', async () => {
    await fc.assert(
      fc.asyncProperty(storage, async (storage) => {
        await app.reset();
        const korra = await app.createUser('korra');
        mockServers(FINE, storage);
        const { status } = await upload(korra);
        expect(status).toBe(503);
        expect(Logger.prototype.error).toHaveBeenCalled();
        vi.mocked(Logger.prototype.error).mockClear();
        expect(await app.count('Meme')).toBe(0);
        expect(await feed()).toEqual([]);
      }),
      { numRuns: 60 }
    );
  }, 120_000);

  test('Keeps every picture', async () => {
    const korra = await app.createUser('korra');
    const stored = mockServers(FINE);
    for (let i = 0; i < 3; i++) expect((await upload(korra)).status).toBe(201);
    expect(stored.size).toBe(3);
  });

  test('Leaves a profile as it was when a picture could not be stored', async () => {
    const korra = await app.createUser('korra', { displayname: 'Korra', photo: 'before.png' });
    mockServers(FINE, { upload: json({}, 500) });
    const { status } = await within(
      5000,
      app
        .send('post', '/user/update_profile', { as: korra })
        .field('displayname', 'After')
        .attach('photo', PICTURE, { filename: 'after.png', contentType: 'image/png' })
    );
    expect(status).toBe(503);
    expect(await app.prisma.models.User.first({ id: korra.id })).toEqual(korra);
  });

  const filename = fc.oneof(
    fc.constantFrom('meme.png', 'page.html', 'a.svg', 'no-extension', '.png.html', '../../a.js'),
    fc.stringMatching(/^[\w ]{1,10}\.[\w]{1,6}$/)
  );
  const EXTENSIONS = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
  };
  const REFUSED = ['image/svg+xml', 'text/html', 'application/pdf', 'video/mp4', 'constructor/a'];
  const contentType = fc.constantFrom(...Object.keys(EXTENSIONS), ...REFUSED);

  test('Has pictures only, whatever they are called', async () => {
    await fc.assert(
      fc.asyncProperty(
        filename,
        contentType,
        fc.constantFrom('meme', 'profile', 'profile of Discord'),
        async (filename, contentType, kind) => {
          const isMeme = kind === 'meme';
          await app.reset();
          const korra = await app.createUser('korra', {
            discord: (discord) => discord.create({ discordId: 'k' }),
          });
          const stored = mockServers(FINE);
          const { status, body } = isMeme
            ? await upload(korra, { filename, contentType })
            : await app
                .send('post', '/user/update_profile', {
                  as: kind === 'profile' ? korra : { discordId: 'k' },
                })
                .field('displayname', 'Korra')
                .attach('photo', PICTURE, { filename, contentType });

          const extension = EXTENSIONS[contentType as keyof typeof EXTENSIONS];
          // Memes can't be a WebP
          if (!extension || (isMeme && extension === 'webp')) {
            expect(status).toBe(422);
            expect(stored.size).toBe(0);
            return;
          }
          expect(status).toBe(isMeme ? 201 : 200);
          const [name] = stored.keys();
          expect(name).toMatch(new RegExp(`^[\\da-f-]{36}\\.${extension}$`));
          if (isMeme) {
            const [meme] = await app.prisma.models.Meme.all();
            expect(meme).toMatchObject({
              id: body.id,
              authorId: korra.id,
              url: `https://ik.imagekit.io/qxhlbjhesx/${name}`,
            });
          } else {
            expect(body).toMatchObject({
              id: korra.id,
              displayname: 'Korra',
              banner: null,
              photo: `https://test.kpoppop.com/${name}`,
            });
          }
        }
      ),
      { numRuns: 60 }
    );
  }, 60_000);
});

test('Posts say how large their picture is, unless that is unknown', async () => {
  const korra = await app.createUser('korra');
  for (const [picture, size] of [
    [png(1080, 1350), { width: 1080, height: 1350 }],
    [PICTURE, { width: null, height: null }],
  ] as const) {
    mockServers(FINE, { picture });
    const { status, body } = await upload(korra, { picture });
    expect(status).toBe(201);
    expect((await feed())[0]).toMatchObject({ id: body.id, ...size });
    expect((await app.send('get', `/meme/${body.id}`)).body).toMatchObject(size);
  }
});

test('Needs a session, before anything is sent to others', async () => {
  const hosts: string[] = [];
  outside.respond(({ host }) => {
    hosts.push(host);
    return FINE;
  });
  const { status } = await upload(undefined);
  expect([401, 403]).toContain(status);
  expect(hosts).toEqual([]);
});

test('Needs a photo', async () => {
  const korra = await app.createUser('korra');
  const { status, body } = await app
    .send('post', '/meme/submit', { as: korra })
    .field('title', 'Meme');
  expect(status).toBe(422);
  expect(body.message).toBe('Choose a photo first.');
});

describe('Too big', () => {
  const LIMIT = 2_000_000;
  const send = (as: { id: number }, field: string, size: number) =>
    app
      .send('post', field === 'file' ? '/meme/submit' : '/user/update_profile', { as })
      .field(field === 'file' ? 'title' : 'displayname', 'Korra')
      .attach(field, Buffer.alloc(size, 1), { filename: 'a.gif', contentType: 'image/gif' });

  test.each(['file', 'photo', 'banner'])(
    'Is refused as a %s, and nothing changes',
    async (field) => {
      const korra = await app.createUser('korra');
      const stored = mockServers(FINE);
      for (const size of [LIMIT + 1, 20 * LIMIT]) {
        const { status } = await within(5000, send(korra, field, size));
        expect(status).toBe(413);
      }
      expect(stored.size).toBe(0);
      expect(await app.count('Meme')).toBe(0);
      expect(await app.prisma.models.User.first({ id: korra.id })).toEqual(korra);
      expect(Logger.prototype.error).not.toHaveBeenCalled();
    }
  );

  test('Is not what fits exactly', async () => {
    const korra = await app.createUser('korra');
    const picture = Buffer.alloc(LIMIT, 1);
    mockServers(FINE, { picture });
    for (const field of ['file', 'photo', 'banner'])
      expect((await send(korra, field, LIMIT)).status).toBeLessThan(300);
  });

  test('Is not both pictures of a profile together', async () => {
    const korra = await app.createUser('korra');
    const picture = Buffer.alloc(LIMIT, 1);
    const stored = mockServers(FINE, { picture });
    const { status, body } = await send(korra, 'photo', LIMIT).attach('banner', picture, {
      filename: 'b.png',
      contentType: 'image/png',
    });
    expect(status).toBe(200);
    expect([...stored.keys()].sort()).toEqual(
      [body.photo, body.banner].map((url) => url.split('/').at(-1)).sort()
    );
    expect(body.photo).toMatch(/\.gif$/);
    expect(body.banner).toMatch(/\.png$/);
  });
});

test('Closing the page during an upload is not an error of the server', async () => {
  const korra = await app.createUser('korra');
  const { port } = app.server.address();
  for (const path of ['/meme/submit', '/user/update_profile']) {
    const upload = httpRequest({
      port,
      path,
      method: 'POST',
      headers: {
        session: JSON.stringify({ id: korra.id }),
        'Content-Type': 'multipart/form-data; boundary=x',
        'Content-Length': 1_000_000,
      },
    });
    upload.on('error', () => {});
    const field = path === '/meme/submit' ? 'file' : 'photo';
    upload.write(
      `--x\r\nContent-Disposition: form-data; name="${field}"; filename="a.png"\r\nContent-Type: image/png\r\n\r\nhalf`
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    upload.destroy();
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(Logger.prototype.error).not.toHaveBeenCalled();
  // Only that, and not everything that goes wrong
  const isDown = vi
    .spyOn(Collection.prototype, 'updateFirst')
    .mockRejectedValue(new Error('Can’t reach the database'));
  const { status } = await app
    .send('post', '/user/update_profile', { as: korra })
    .field('displayname', 'Korra');
  isDown.mockRestore();
  expect(status).toBe(500);
  expect(Logger.prototype.error).toHaveBeenCalled();
});

test('Has limits on everything else in it too', async () => {
  const korra = await app.createUser('korra');
  mockServers(FINE);
  const profile = () => app.send('post', '/user/update_profile', { as: korra });
  const many = profile();
  for (let i = 0; i < 11; i++) many.field(`field${i}`, 'a');
  expect((await many).status).toBe(400);
  expect((await profile().field('displayname', 'a'.repeat(10_001))).status).toBe(400);
  const link = app
    .send('put', '/user/add_social', { as: korra })
    .field('title', 'Mine')
    .field('url', 'https://example.com')
    .attach('file', PICTURE, { filename: 'a.png', contentType: 'image/png' });
  expect((await link).status).toBe(400);
});
