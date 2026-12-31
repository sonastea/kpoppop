import * as fc from 'fast-check';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';

const save = vi.hoisted(() => vi.fn());
const names: string[] = vi.hoisted(() => []);
vi.mock('firebase-admin/storage', () => ({
  getStorage: () => ({
    bucket: () => ({
      file: (name: string) => {
        names.push(name);
        return { save };
      },
    }),
  }),
}));

let app: TestApp;

beforeAll(async () => {
  app = await createApp();
});
beforeEach(() => app.reset());
afterAll(() => app.close());

/** What the detector responds with, or that it's down. */
const detector = fc.oneof(
  fc.double({ min: 0, max: 1, noNaN: true }),
  fc.constantFrom('down' as const, 'error' as const, 'nonsense' as const)
);
const mockDetector = (result: number | string) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    if (result === 'down') throw new TypeError('fetch failed');
    if (result === 'error') return Response.json({ error: 'Out of memory' }, { status: 500 });
    return Response.json(result === 'nonsense' ? {} : { predictions: [[result]] });
  });

const filename = fc.oneof(
  fc.constantFrom('meme.png', 'page.html', 'a.svg', 'no-extension', '.png.html'),
  fc.stringMatching(/^[\w ]{1,10}\.[\w]{1,6}$/)
);
const IMAGES = ['image/png', 'image/jpeg', 'image/gif'];

test('Only shows a meme right away when the detector said it is fine', async () => {
  const upload = fc.record({
    filename,
    contentType: fc.constantFrom(...IMAGES, 'image/svg+xml', 'text/html', 'video/mp4'),
    probability: detector,
    flagged: fc.boolean(),
    isStorageDown: fc.boolean(),
  });

  await fc.assert(
    fc.asyncProperty(upload, async (upload) => {
      const { filename, contentType, probability, flagged, isStorageDown } = upload;
      await app.reset();
      const korra = await app.createUser('korra');
      mockDetector(probability);
      save.mockReset().mockImplementation(async () => {
        if (isStorageDown) throw new Error('Storage is down');
      });
      names.length = 0;

      const response = await app
        .send('post', '/meme/submit', { as: korra })
        .field('title', 'Meme')
        .field('url', '')
        .field('flagged', `${flagged}`)
        .attach('file', Buffer.from('image'), { filename, contentType });
      const memes = await app.prisma.meme.findMany();

      const isExplicit =
        contentType !== 'image/gif' && typeof probability === 'number' && probability > 0.5;
      if (!IMAGES.includes(contentType) || isExplicit) {
        expect(response.status).toBe(422);
        expect(memes).toEqual([]);
        expect(names).toEqual([]);
        return;
      }
      // Not a post without its picture
      if (isStorageDown) {
        expect(response.status).toBe(500);
        expect(memes).toEqual([]);
        return;
      }

      expect(response.status).toBe(201);
      const isFine =
        contentType !== 'image/gif' && typeof probability === 'number' && probability <= 0.25;
      expect(response.body.flagged).toBe(flagged || !isFine);
      const { body: feed } = await app.send('post', '/meme/posts', { body: { cursor: 0 } });
      expect(feed).toHaveLength(isFine && !flagged ? 1 : 0);
      expect(memes).toHaveLength(1);
      expect(names).toEqual([expect.stringMatching(/^[\da-f-]{36}\.(png|jpg|gif)$/)]);
      expect(memes[0].url).toBe(`https://ik.imagekit.io/qxhlbjhesx/${names[0]}`);
    })
  );
}, 60_000);

test('Needs a photo', async () => {
  const korra = await app.createUser('korra');
  const { status, body } = await app
    .send('post', '/meme/submit', { as: korra })
    .field('title', 'Meme');
  expect(status).toBe(422);
  expect(body.message).toBe('Choose a photo first.');
});

test('Pictures of a profile never open as a page, whatever they are called', async () => {
  const picture = fc.record({
    filename,
    contentType: fc.constantFrom(...IMAGES, 'image/webp', 'image/svg+xml', 'text/html'),
  });

  await fc.assert(
    fc.asyncProperty(picture, fc.boolean(), async ({ filename, contentType }, isDiscord) => {
      await app.reset();
      const korra = await app.createUser('korra', { discord: { create: { discordId: 'k' } } });
      save.mockReset().mockResolvedValue(undefined);
      names.length = 0;

      const { status, body } = await app
        .send('post', '/user/update_profile', { as: isDiscord ? { discordId: 'k' } : korra })
        .field('displayname', 'Korra')
        .attach('photo', Buffer.from('image'), { filename, contentType });

      const isAllowed = [...IMAGES, 'image/webp'].includes(contentType);
      expect(status).toBe(isAllowed ? 200 : 422);
      if (!isAllowed) {
        expect(names).toEqual([]);
        return;
      }
      expect(names).toEqual([expect.stringMatching(/^[\da-f-]{36}\.(png|jpg|gif|webp)$/)]);
      expect(body).toMatchObject({
        id: korra.id,
        displayname: 'Korra',
        banner: null,
        photo: `https://test.kpoppop.com/${names[0]}`,
      });
    }),
    { numRuns: 50 }
  );
}, 60_000);
