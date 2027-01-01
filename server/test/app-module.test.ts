import { Test } from '@nestjs/testing';
import { DiscordStrategy } from 'src/auth/strategies/discord.strategy';
import { PrismaService } from 'src/database/prisma.service';
import { InboxesService } from 'src/inboxes/inboxes.service';
import { LimitsService } from 'src/limits/limits.service';
import { PrismaSessionStore } from 'src/store/prisma-session-store';
import { expect, test, vi } from 'vitest';

// The other tests have a part of the modules, this has all of them. It doesn't start anything.
test('Every module gets what it needs', async () => {
  for (const name of [
    ...['DISCORDBOT_TOKEN', 'DISCORDBOT_WEBHOOK', 'DISCORD_CALLBACK_URL', 'DISCORD_CLIENT_ID'],
    ...['DISCORD_CLIENT_SECRET', 'JWT_VERIFICATION_SECRET', 'JWT_VERIFICATION_EXPIRATION_TIME'],
    ...['EMAIL_CONFIRMATION_URL', 'MAIL_USER', 'MAIL_PASSWORD', 'SESSION_SECRET_KEY'],
    'RECAPTCHA_SECRET',
  ])
    vi.stubEnv(name, 'value');
  for (const name of ['THROTTLE_TTL', 'THROTTLE_LIMIT', 'PORT']) vi.stubEnv(name, '1');
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('STORAGE_BUCKET', 'test.kpoppop.com');
  vi.stubEnv('REDIS_URL', 'redis://localhost');
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/kpoppop');

  // Checks these variables when it's imported
  const { AppModule } = await import('src/app.module');
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LimitsService)
    .useValue(new LimitsService())
    .overrideProvider(InboxesService)
    .useValue(new InboxesService())
    .compile();
  for (const provider of [DiscordStrategy, PrismaService, PrismaSessionStore])
    expect(!!module.get(provider, { strict: false }), provider.name).toBe(true);
});
