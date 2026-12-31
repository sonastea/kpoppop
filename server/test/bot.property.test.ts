import { Logger } from '@nestjs/common';
import { EventEmitter } from 'events';
import * as fc from 'fast-check';
import { BotGateway } from 'src/discord/bot.gateway';
import { LimitsService } from 'src/limits/limits.service';
import { beforeEach, expect, test, vi } from 'vitest';

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
});

/** The bots of a few processes, which hear about the same things. */
const createBots = (count: number, { send = vi.fn(), updateMeme = vi.fn() } = {}) => {
  // They share it through Redis
  const limits = new LimitsService();
  const notifications = new EventEmitter();
  const client = { channels: { fetch: async () => ({ send }) } };
  const bots = Array.from(
    { length: count },
    () =>
      new BotGateway(
        client as any,
        { subscriber: { notifications } } as any,
        { updateMeme } as any,
        limits
      )
  );
  return { bots, send, updateMeme };
};

const meme = fc.record({
  id: fc.integer({ min: 1, max: 5 }),
  // The database has up to 320
  title: fc.string({ unit: 'binary', minLength: 1, maxLength: 320, size: 'max' }),
  url: fc.option(fc.webUrl()),
  authorId: fc.integer({ min: 1 }),
});

test('Asks for approval of each meme once, and survives when it can not', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(meme, { minLength: 1, maxLength: 5 }),
      fc.integer({ min: 1, max: 4 }),
      fc.boolean(),
      async (memes, processes, isDown) => {
        const send = vi.fn(async (_message: any) => {
          if (isDown) throw new Error('Discord is down');
        });
        const { bots } = createBots(processes, { send });
        for (const meme of memes) await Promise.all(bots.map((bot) => bot.askForApproval(meme)));

        const asked = send.mock.calls.map(([{ embeds }]) => +embeds[0].data.fields[1].value);
        expect(asked).toEqual([...new Set(memes.map(({ id }) => id))]);
        for (const [{ embeds }] of send.mock.calls)
          expect(embeds[0].data.title.length).toBeLessThanOrEqual(256);
      }
    ),
    { examples: [[[{ id: 1, title: 'a'.repeat(320), url: null, authorId: 1 }], 2, false]] }
  );
});

test('Handles a button once, and says when the meme is gone', async () => {
  const press = fc.record({
    customId: fc.constantFrom('APPROVE', 'DENY'),
    role: fc.constantFrom('Administrator', 'Moderator', 'Member', undefined),
    outcome: fc.constantFrom('works', 'is gone', 'fails'),
    processes: fc.integer({ min: 1, max: 4 }),
  });

  await fc.assert(
    fc.asyncProperty(press, async ({ customId, role, outcome, processes }) => {
      const updateMeme = vi.fn(async (_params: any) => {
        if (outcome === 'is gone') throw Object.assign(new Error(), { code: 'P2025' });
        if (outcome === 'fails') throw new Error('The database is down');
      });
      const { bots } = createBots(processes, { updateMeme });
      const member = role && {
        id: '1',
        displayName: 'korra',
        roles: { cache: [{ name: role }] },
      };
      const interaction = {
        id: 'press',
        customId,
        isButton: () => true,
        user: { id: '1' },
        channel: { members: new Map(member ? [['1', member]] : []) },
        message: { embeds: [{ fields: [{ value: '7' }, { value: '12' }] }] },
        reply: vi.fn(async (_reply: any) => {}),
        update: vi.fn(async (_update: any) => {}),
      };
      await Promise.all(bots.map((bot) => bot.onButtonInteract([interaction] as any)));

      const isModerator = role === 'Administrator' || role === 'Moderator';
      const isApproved = customId === 'APPROVE';
      expect(updateMeme.mock.calls).toEqual(
        isModerator
          ? [[{ where: { id: 12 }, data: { active: isApproved, flagged: !isApproved } }]]
          : []
      );
      expect(interaction.update).toHaveBeenCalledTimes(isModerator && outcome === 'works' ? 1 : 0);
      const replies = interaction.reply.mock.calls.map(([{ content }]) => content);
      if (!isModerator) expect(replies).toEqual(['You do not have the required role!']);
      else expect(replies).toEqual(outcome === 'is gone' ? ['Meme 12 doesn’t exist anymore.'] : []);
    })
  );
});
