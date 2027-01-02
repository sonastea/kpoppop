import { Collection } from '@prisma/orm-postgres/orm-client';
import { Logger } from '@nestjs/common';
import { Client } from 'discord.js';
import { EventEmitter } from 'events';
import * as fc from 'fast-check';
import { BotGateway } from 'src/discord/bot.gateway';
import { LimitsService } from 'src/limits/limits.service';
import { MemeService } from 'src/meme/meme.service';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { Agent } from 'undici';
import { createApp, type TestApp } from './app';
import { badReply, createOutside, json, type Reply, within } from './outside';

let app: TestApp;
let outside: Awaited<ReturnType<typeof createOutside>>;
let clients: Client[] = [];
let defaultDelays: number[];

beforeAll(async () => {
  vi.stubEnv('DISCORD_CHANNEL_ID', CHANNEL);
  outside = await createOutside();
  app = await createApp();
});
beforeEach(async () => {
  for (const level of ['log', 'warn', 'error'] as const)
    vi.spyOn(Logger.prototype, level).mockImplementation(() => {});
  await app.reset();
});
afterEach(async () => {
  await Promise.all(clients.map((client) => client.destroy()));
  clients = [];
});
afterAll(async () => {
  await app.close();
  await outside.close();
});

const GUILD = '1000000000000000001';
const CHANNEL = '1000000000000000002';
const BOT = '1000000000000000003';
const ROLES = { Administrator: '11', Moderator: '12', Member: '13' };

const channelData = { id: CHANNEL, guild_id: GUILD, type: 0, name: 'approvals' };

/** Processes of the server, each with the real library of Discord. */
const createProcesses = (count: number, { knowsChannel = true, hasRedis = true } = {}) => {
  // They share it through Redis, and each have their own without it
  const shared = new LimitsService();
  return Array.from({ length: count }, () => {
    const client = new Client({
      intents: [],
      rest: {
        api: `http://127.0.0.1:${outside.port}/discord`,
        timeout: 100,
        retries: 0,
        rejectOnRateLimit: () => true,
        // Five minutes otherwise, for a response that starts and never ends
        agent: new Agent({ bodyTimeout: 100 }) as any,
      },
    });
    clients.push(client);
    client.rest.setToken('token');
    // What Discord sends about a server after connecting
    (client.guilds as any)._add({
      id: GUILD,
      name: 'kpoppop',
      roles: Object.entries({ '@everyone': GUILD, ...ROLES }).map(([name, id]) => ({
        id,
        name,
        permissions: '0',
      })),
      channels: knowsChannel ? [channelData] : [],
    });
    const notifications = new EventEmitter();
    const memeService = new MemeService(app.prisma as any);
    const bot = new BotGateway(
      client as any,
      { subscriber: { notifications } } as any,
      memeService,
      hasRedis ? shared : new LimitsService()
    );
    defaultDelays = (bot as any).retryDelays;
    Object.assign(bot, { retryDelays: [5, 5, 5] });
    return { bot, client, notifications };
  });
};

type Message = { embeds: { title: string; fields: { value: string }[] }[]; nonce?: string };

describe('Asking for approval', () => {
  /** Whether Discord got it before something went wrong with the connection. */
  type Attempt = { reply: Reply; isPosted: boolean };

  /** Refuses what Discord refuses, and only shows a message with the same nonce once. */
  const mockChannel = (attempts: Attempt[], channel: Reply = json(channelData)) => {
    const sent: Message[] = [];
    const shown: Message[] = [];
    const left = [...attempts];
    outside.respond(({ path, req, body }) => {
      if (req.method === 'GET')
        return path === `/v10/channels/${CHANNEL}`
          ? channel
          : json({ message: 'Unknown Channel', code: 10003 }, 404);
      expect(path).toBe(`/v10/channels/${CHANNEL}/messages`);
      const message: Message & { enforce_nonce?: boolean } = JSON.parse(body);
      sent.push(message);
      const { title } = message.embeds[0];
      if (!title.trim() || title.length > 256 || !title.isWellFormed())
        return json({ message: 'Invalid Form Body', code: 50035 }, 400);

      const attempt = left.shift();
      const isShown =
        message.enforce_nonce && shown.some(({ nonce }) => nonce && nonce === message.nonce);
      if ((!attempt || attempt.isPosted) && !isShown) shown.push(message);
      return attempt?.reply ?? json({ id: '5', channel_id: CHANNEL, ...message });
    });
    return { shown, sent };
  };
  const idsOf = (messages: Message[]) => messages.map(({ embeds }) => +embeds[0].fields[1].value);

  const title = fc.oneof(
    fc.string({ unit: 'binary', minLength: 1, maxLength: 320, size: 'max' }),
    fc.constantFrom(' ', '\n\t', '🍭'.repeat(300), `a${'🍭'.repeat(300)}`, 'a'.repeat(320))
  );
  const PICTURE_URL = 'https://example.com/a.png';
  const meme = (title: string, id = 1, url: string | null = PICTURE_URL) => ({
    id,
    title,
    authorId: 7,
    url,
  });

  test('Asks once about each meme, whatever it is and however often processes hear it', async () => {
    const memes = fc.record({
      id: fc.integer({ min: 1, max: 5 }),
      title,
      url: fc.option(fc.webUrl()),
    });
    await fc.assert(
      fc.asyncProperty(
        fc.array(memes, { minLength: 1, maxLength: 5 }),
        fc.integer({ min: 1, max: 4 }),
        fc.boolean(),
        async (memes, count, knowsChannel) => {
          const { shown, sent } = mockChannel([]);
          const processes = createProcesses(count, { knowsChannel });
          for (const { id, title, url } of memes)
            await Promise.all(processes.map(({ bot }) => bot.askForApproval(meme(title, id, url))));
          expect(idsOf(shown)).toEqual([...new Set(memes.map(({ id }) => id))]);
          // They agreed on who does it, so Discord didn't have to refuse any
          expect(sent).toHaveLength(shown.length);
          for (const { embeds, components } of shown as any[]) {
            const [embed] = embeds;
            const { title, url } = memes.find(({ id }) => embed.fields[1].value === `${id}`);
            expect([embed.fields[0].value, embed.url, embed.image?.url]).toEqual(
              url === null ? ['7', undefined, undefined] : ['7', embed.url, embed.url]
            );
            if (url !== null) expect(new URL(embed.url).href).toBe(new URL(url).href);
            if (title.length <= 256) expect(embed.title).toBe(title.trim() || 'Untitled');
            else if (title.trim() === title) expect(title.startsWith(embed.title)).toBe(true);
            if (title.trim() === title)
              expect(embed.title.length).toBeGreaterThan(title.length > 256 ? 200 : 0);
            expect(
              components[0].components.map(({ custom_id, label, disabled }: any) => [
                custom_id,
                label,
                !!disabled,
              ])
            ).toEqual([
              ['APPROVE', 'APPROVE', false],
              ['DENY', 'DENY', false],
            ]);
          }
        }
      ),
      { numRuns: 60 }
    );
  }, 60_000);

  test('Gets there once Discord works again, and still only once', async () => {
    const attempt = fc.record({ reply: badReply, isPosted: fc.boolean() });
    await fc.assert(
      fc.asyncProperty(
        fc.array(attempt, { maxLength: 3 }),
        fc.integer({ min: 1, max: 3 }),
        fc.boolean(),
        async (attempts, count, hasRedis) => {
          const { shown } = mockChannel(attempts);
          const processes = createProcesses(count, { hasRedis });
          await within(
            5000,
            Promise.all(processes.map(({ bot }) => bot.askForApproval(meme('Meme'))))
          );
          expect(idsOf(shown)).toEqual([1]);
        }
      ),
      { numRuns: 80 }
    );
  }, 120_000);

  test('Asks when the database says there is a new meme', async () => {
    const { shown } = mockChannel([]);
    const [{ notifications }] = createProcesses(1);
    notifications.emit('new_meme', meme('Meme'));
    await vi.waitFor(() => expect(idsOf(shown)).toEqual([1]));
  });

  test('Only sends it from one process while they share Redis, and keeps trying for a minute', async () => {
    const { shown } = mockChannel([]);
    const send = vi.fn();
    const processes = createProcesses(3);
    for (const { client } of processes)
      client.rest.on('response', (request) => request.method === 'POST' && send());
    await Promise.all(processes.map(({ bot }) => bot.askForApproval(meme('Meme'))));
    expect(idsOf(shown)).toEqual([1]);
    expect(send).toHaveBeenCalledOnce();
    expect(defaultDelays.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(60_000);
  });

  test('Is not asked again by a process that is late, and waits between attempts', async () => {
    const failed: Attempt = { reply: json({}, 500), isPosted: false };
    const { shown } = mockChannel([failed, failed]);
    const [first, late] = createProcesses(2);
    Object.assign(first.bot, { retryDelays: [100, 200, 5] });
    const posts: number[] = [];
    for (const { client } of [first, late])
      client.rest.on('response', (request) => request.method === 'POST' && posts.push(Date.now()));
    await first.bot.askForApproval(meme('Meme'));
    await late.bot.askForApproval(meme('Meme'));
    expect(idsOf(shown)).toEqual([1]);
    expect(posts).toHaveLength(3);
    expect(posts[1] - posts[0]).toBeGreaterThanOrEqual(95);
    expect(posts[2] - posts[1]).toBeGreaterThanOrEqual(195);
  });

  test('Gives up and reports it when that takes too long, and the next one works', async () => {
    const failed: Attempt = { reply: json({}, 500), isPosted: false };
    const { shown } = mockChannel(Array(4).fill(failed));
    const [{ bot }] = createProcesses(1);
    await within(5000, bot.askForApproval(meme('Meme')));
    expect(Logger.prototype.error).toHaveBeenCalledOnce();
    expect(shown).toEqual([]);
    await bot.askForApproval(meme('Meme', 2));
    expect(idsOf(shown)).toEqual([2]);
  });

  test('Survives a channel that is not there, or is something else', async () => {
    const channel = fc.oneof(
      badReply,
      fc
        .constantFrom<unknown>(
          { ...channelData, guild_id: '404' },
          { ...channelData, type: 4 },
          { ...channelData, type: 999 },
          {}
        )
        .map((data) => json(data))
    );
    await fc.assert(
      fc.asyncProperty(channel, async (channel) => {
        mockChannel([], channel);
        const [{ bot }] = createProcesses(1, { knowsChannel: false });
        await within(5000, bot.askForApproval(meme('Meme')));
        expect(Logger.prototype.error).toHaveBeenCalled();
        vi.mocked(Logger.prototype.error).mockClear();
      }),
      { numRuns: 40 }
    );
  }, 60_000);

  test.each([undefined, null, {}, 'text', 5])('Survives a notification of %j', async (payload) => {
    const { sent } = mockChannel([]);
    const [{ bot }] = createProcesses(1);
    await expect(bot.askForApproval(payload as any)).resolves.toBeUndefined();
    expect(sent).toEqual([]);
  });
});

describe('Pressing a button', () => {
  type Press = {
    customId: string;
    roles: string[];
    embeds?: unknown[];
    /** Somewhere else than in the server, like in a private message. */
    isOutsideGuild?: boolean;
  };
  let presses = 0;
  const packet = ({ customId, roles, embeds, isOutsideGuild }: Press, memeId: number) => {
    const user = { id: '21', username: 'korra', discriminator: '0', avatar: null };
    const author = { ...user, id: BOT, username: 'KpoppopBot', bot: true };
    return {
      id: `${2_000_000 + ++presses}`,
      application_id: BOT,
      type: 3,
      token: 'press',
      version: 1,
      channel_id: CHANNEL,
      channel: channelData,
      ...(isOutsideGuild
        ? { user }
        : {
            guild_id: GUILD,
            member: { user, roles, permissions: '0', joined_at: '2026-01-01T00:00:00Z', flags: 0 },
          }),
      data: { custom_id: customId, component_type: 2 },
      message: {
        id: '3000000',
        channel_id: CHANNEL,
        type: 0,
        content: '',
        author,
        timestamp: '2026-01-01T00:00:00Z',
        edited_timestamp: null,
        mentions: [],
        mention_roles: [],
        attachments: [],
        components: [],
        embeds: embeds ?? [
          {
            fields: [
              { name: 'authorId: ', value: '1' },
              { name: 'memeId: ', value: `${memeId}` },
            ],
          },
        ],
      },
      locale: 'en-US',
      entitlements: [],
      authorizing_integration_owners: {},
      app_permissions: '0',
    };
  };

  /** Everything the person who pressed gets to see, from the real requests. */
  const mockDiscord = ({
    acknowledge,
    edit,
  }: { acknowledge?: Reply | (() => Reply); edit?: Reply } = {}) => {
    const requests: { method: string; path: string; body: any }[] = [];
    outside.respond(({ path, req, body }) => {
      requests.push({ method: req.method, path, body: JSON.parse(body || '{}') });
      if (path.includes('/callback'))
        return typeof acknowledge === 'function'
          ? acknowledge()
          : (acknowledge ?? { kind: 'reply', status: 204, body: '' });
      return edit ?? json({ id: '3000000', channel_id: CHANNEL });
    });
    return requests;
  };

  const press = async (
    processes: ReturnType<typeof createProcesses>,
    data: ReturnType<typeof packet>
  ) => {
    await within(
      5000,
      Promise.all(
        processes.map(async ({ bot, client }) => {
          const received = new Promise<any>((resolve) => client.once('interactionCreate', resolve));
          (client as any).actions.InteractionCreate.handle(structuredClone(data));
          await bot.onButtonInteract([await received] as any);
        })
      )
    );
  };

  const setUp = async (before = BEFORE) => {
    await app.reset();
    const { id } = await app.createUser('korra');
    return app.createMeme(id, before);
  };
  const stateOf = async (id: number) => {
    const { active, flagged } = await app.prisma.models.Meme.first({ id });
    return { active, flagged };
  };
  const BEFORE = { active: true, flagged: true };
  const AFTER: Record<string, typeof BEFORE> = {
    APPROVE: { active: true, flagged: false },
    DENY: { active: false, flagged: true },
  };
  /** Only who pressed sees it. */
  const isPrivate = ({ body }: { body: any }) => ((body.data ?? body).flags & 64) !== 0;

  const isTold =
    (id: number) =>
    ({ method, body }: { method: string; body: any }) =>
      method === 'POST' && isPrivate({ body }) && `${body.content}`.endsWith(`memeId: ${id}`);

  test('Does what a moderator chose, once, and nothing for anybody else', async () => {
    const pressing = fc.record({
      customId: fc.constantFrom('APPROVE', 'DENY', 'approve', 'OTHER', 'toString'),
      roles: fc.subarray(['Administrator', 'Moderator', 'Member', 'unknown']),
      isOutsideGuild: fc.boolean(),
      count: fc.integer({ min: 1, max: 3 }),
      before: fc.record({ active: fc.boolean(), flagged: fc.boolean() }),
    });
    await fc.assert(
      fc.asyncProperty(pressing, async ({ customId, roles, isOutsideGuild, count, before }) => {
        const { id } = await setUp(before);
        const update = vi.spyOn(MemeService.prototype, 'setVisible');
        const requests = mockDiscord();
        const roleIds = roles.map((role) => ROLES[role as keyof typeof ROLES] ?? '99');
        await press(
          createProcesses(count),
          packet({ customId, roles: roleIds, isOutsideGuild }, id)
        );

        const isModerator =
          !isOutsideGuild && roles.some((role) => ['Administrator', 'Moderator'].includes(role));
        const isDecision = Object.hasOwn(AFTER, customId) && isModerator;
        expect(await stateOf(id)).toEqual(isDecision ? AFTER[customId] : before);
        expect(update).toHaveBeenCalledTimes(isDecision ? 1 : 0);
        update.mockRestore();
        const edits = requests.filter(({ method }) => method === 'PATCH');
        expect(edits).toHaveLength(isDecision ? 1 : 0);
        if (isDecision) {
          expect(edits[0].body.content).toBe(
            `korra ${customId === 'APPROVE' ? 'approved' : 'denied'} memeId: ${id}`
          );
          // Changing their mind is still possible
          expect(
            edits[0].body.components[0].components.map(({ custom_id, disabled }) => [
              custom_id,
              !!disabled,
            ])
          ).toEqual([
            ['APPROVE', customId === 'APPROVE'],
            ['DENY', customId === 'DENY'],
          ]);
        } else if (Object.hasOwn(AFTER, customId)) {
          expect(requests).toHaveLength(1);
          expect(isPrivate(requests[0])).toBe(true);
          expect(requests[0].body.data.content).toBe('You do not have the required role!');
        }
      }),
      { numRuns: 100 }
    );
  }, 120_000);

  test('Only decides what the moderator sees was decided, or at least was received', async () => {
    const replies = fc.record({ acknowledge: badReply, edit: badReply }, { requiredKeys: [] });
    await fc.assert(
      fc.asyncProperty(
        replies,
        fc.constantFrom('APPROVE', 'DENY'),
        async ({ acknowledge, edit }, customId) => {
          const { id } = await setUp();
          const requests = mockDiscord({ acknowledge, edit });
          await press(createProcesses(2), packet({ customId, roles: [ROLES.Moderator] }, id));
          // Discord says that it failed when we don't respond, so then it has to be true
          const isAcknowledged =
            !acknowledge || (acknowledge.kind === 'reply' && acknowledge.status < 300);
          expect(await stateOf(id)).toEqual(isAcknowledged ? AFTER[customId] : BEFORE);
          if (!isAcknowledged) expect(Logger.prototype.error).toHaveBeenCalled();
          vi.mocked(Logger.prototype.error).mockClear();
          // Without the edit, the message looks like nothing happened
          const isEdited = !edit || (edit.kind === 'reply' && edit.status < 300);
          if (isAcknowledged && !isEdited) expect(requests.filter(isTold(id))).not.toEqual([]);
        }
      ),
      { numRuns: 80 }
    );
  }, 120_000);

  test('Is decided once when a process hears about it late', async () => {
    const { id } = await setUp();
    const requests = mockDiscord();
    const [first, late] = createProcesses(2);
    const data = packet({ customId: 'DENY', roles: [ROLES.Moderator] }, id);
    await press([first], data);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await press([late], data);
    expect(requests.filter(({ path }) => path.includes('/callback'))).toHaveLength(1);
  });

  test('Every press counts, also when they change their mind', async () => {
    const { id } = await setUp();
    mockDiscord();
    const processes = createProcesses(2);
    for (const customId of ['APPROVE', 'DENY', 'APPROVE']) {
      await press(processes, packet({ customId, roles: [ROLES.Moderator] }, id));
      expect(await stateOf(id)).toEqual(AFTER[customId]);
    }
  });

  test('Is decided once without Redis, because Discord only accepts one response', async () => {
    const { id } = await setUp();
    const update = vi.spyOn(MemeService.prototype, 'setVisible');
    let acknowledged = 0;
    const requests = mockDiscord({
      acknowledge: () =>
        acknowledged++
          ? json({ message: 'Interaction has already been acknowledged.', code: 40060 }, 400)
          : { kind: 'reply', status: 204, body: '' },
    });
    await press(
      createProcesses(3, { hasRedis: false }),
      packet({ customId: 'APPROVE', roles: [ROLES.Moderator] }, id)
    );
    expect(acknowledged).toBe(3);
    expect(update).toHaveBeenCalledOnce();
    expect(requests.filter(({ method }) => method === 'PATCH')).toHaveLength(1);
    expect(await stateOf(id)).toEqual(AFTER.APPROVE);
  });

  test('Responds before it uses the database, which can take longer than Discord waits', async () => {
    const { id } = await setUp();
    const requests = mockDiscord();
    const order: string[] = [];
    const { setVisible } = MemeService.prototype;
    vi.spyOn(MemeService.prototype, 'setVisible').mockImplementation(function (...params) {
      order.push(requests.length > 0 ? 'after' : 'before');
      return setVisible.apply(this, params);
    });
    await press(createProcesses(1), packet({ customId: 'APPROVE', roles: [ROLES.Moderator] }, id));
    expect(order).toEqual(['after']);
  });

  test('Says which meme is gone', async () => {
    const { id } = await setUp();
    await app.prisma.models.Meme.where({ id }).deleteFirst();
    const requests = mockDiscord();
    await press(createProcesses(2), packet({ customId: 'DENY', roles: [ROLES.Moderator] }, id));
    const told = requests.map(({ body }) => body.content).filter(Boolean);
    expect(told).toEqual([`Meme ${id} doesn’t exist anymore.`]);
    expect(Logger.prototype.error).not.toHaveBeenCalled();
  });

  test('What its author removed stays removed, and can still be denied', async () => {
    const korra = await app.createUser('korra');
    const { id } = await app.createMeme(korra.id, { flagged: true });
    await app.send('put', `/meme/remove/${id}`, { as: korra });
    const decide = async (customId: string) => {
      const requests = mockDiscord();
      await press(createProcesses(2), packet({ customId, roles: [ROLES.Moderator] }, id));
      expect(await stateOf(id)).toEqual({ active: false, flagged: true });
      return requests.map(({ body }) => body.content).filter(Boolean);
    };
    expect(await decide('APPROVE')).toEqual([`Meme ${id} was removed by its author.`]);
    expect(await decide('DENY')).toEqual([`korra denied memeId: ${id}`]);
    expect(await decide('APPROVE')).toEqual([`Meme ${id} was removed by its author.`]);
    expect(Logger.prototype.error).not.toHaveBeenCalled();
  });

  test('Tells the moderator when the meme is gone, or it is unclear which one it is', async () => {
    const broken = fc.constantFrom<unknown[]>(
      [],
      [{}],
      [{ fields: [] }],
      [{ fields: [{ name: 'memeId: ', value: 'text' }] }],
      [{ fields: [{ name: 'authorId: ', value: '1' }] }],
      [{ fields: [{ name: 'memeId: ', value: '404' }] }],
      [{ fields: [{ name: 'memeId: ', value: '99999999999' }] }],
      [{ fields: [{ name: 'memeId: ', value: '-1' }] }]
    );
    await fc.assert(
      fc.asyncProperty(broken, async (embeds) => {
        const { id } = await setUp();
        const requests = mockDiscord();
        await press(
          createProcesses(1),
          packet({ customId: 'DENY', roles: [ROLES.Moderator], embeds }, id)
        );
        expect(await stateOf(id)).toEqual(BEFORE);
        const told = requests.filter(({ body }) => (body.data ?? body).content);
        expect(told).toHaveLength(1);
        expect(isPrivate(told[0])).toBe(true);
        const isGone = JSON.stringify(embeds).includes('404');
        expect((told[0].body.data ?? told[0].body).content).toMatch(
          isGone ? /404 doesn’t exist/ : /unclear/
        );
        // It would look like something was decided
        expect(requests.filter(({ method }) => method === 'PATCH')).toEqual([]);
      }),
      { numRuns: 30 }
    );
  });

  test('Tells the moderator when the database is down', async () => {
    const { id } = await setUp();
    const requests = mockDiscord();
    const isDown = vi
      .spyOn(Collection.prototype, 'updateFirst')
      .mockRejectedValue(new Error('Can’t reach the database'));
    await press(createProcesses(1), packet({ customId: 'DENY', roles: [ROLES.Moderator] }, id));
    isDown.mockRestore();
    expect(requests.at(-1).body.content).toMatch(/try again/);
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('Can’t reach'));
    const told = requests.filter(({ body }) => (body.data ?? body).content);
    expect(told).toHaveLength(1);
    expect(isPrivate(told[0])).toBe(true);
    expect(Logger.prototype.error).toHaveBeenCalled();
  });
});
