import * as bcrypt from 'bcrypt';

const VISITORS = {
  user: { id: 1 },
  other: { id: 2 },
  admin: { id: 3 },
  moderator: { id: 4 },
  banned: { id: 5 },
  /** Logged in with Discord. */
  discord: { discordId: 'd-bolin' },
  /** Logged in with Discord, but still has to choose a username. */
  registering: { discordId: 'd-new' },
};

export type Visitor = keyof typeof VISITORS | 'nobody';
export const VISITOR_NAMES = ['nobody', ...Object.keys(VISITORS)] as Visitor[];

const uuid = (id: number) => `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`;
export const CONVERSATION = { korraAsami: uuid(1), notes: uuid(2), discord: uuid(3) };
export const OTHERS_CONVERSATION = uuid(5);
export const SOCIAL_LINK = { korra: uuid(11), asami: uuid(13), bolin: uuid(14) };

const password = bcrypt.hashSync('password', 4);

const sessions = Object.entries(VISITORS)
  .map(([name, user]) => {
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const cookie = {
      originalMaxAge: 7 * 24 * 60 * 60 * 1000,
      expires,
      secure: true,
      httpOnly: true,
      domain: '.kpoppop.com',
      path: '/',
      sameSite: 'lax',
    };
    const data = JSON.stringify({ cookie, passport: { user } });
    return `('seed-${name}', 'seed-${name}', '${data}', '${expires}')`;
  })
  .join();

// Written as SQL, so that no version of Prisma decides what's in there
export const SEED = `
INSERT INTO "User" (username, email, password, displayname, banner, photo, role, status, "createdAt", "updatedAt") VALUES
  ('korra', 'korra@example.com', '${password}', 'Avatar 🌊', 'https://example.com/banner.png', 'https://example.com/korra.png', 'USER', 'ACTIVE', '2024-01-01 10:00:00.123+00', '2024-01-02 10:00:00+00'),
  ('asami', 'asami@example.com', '${password}', NULL, NULL, NULL, 'USER', 'ACTIVE', '2024-01-01 11:00:00.123456+00', NULL),
  ('admin', 'admin@example.com', NULL, 'Admin', NULL, NULL, 'ADMIN', 'ACTIVE', '2024-01-01 12:00:00+00', NULL),
  ('moderator', 'moderator@example.com', NULL, 'Moderator', NULL, NULL, 'MODERATOR', 'ACTIVE', '2024-01-01 13:00:00+00', NULL),
  ('banned', 'banned@example.com', '${password}', '', NULL, NULL, 'USER', 'BANNED', '2024-01-01 14:00:00+00', NULL),
  ('bolin', 'bolin@example.com', NULL, 'Bolin', NULL, 'https://example.com/bolin.png', 'USER', 'ACTIVE', '2024-01-01 15:00:00+00', NULL),
  ('mako', 'mako@example.com', '${password}', NULL, NULL, NULL, 'USER', 'SUSPENDED', '2024-01-01 16:00:00+00', NULL);

INSERT INTO "DiscordUser" ("discordId", "accessToken", "refreshToken", "userId") VALUES
  ('d-bolin', 'token-bolin', 'refresh-bolin', 6),
  ('d-new', 'token-new', 'refresh-new', NULL);

INSERT INTO "SocialMedia" (uuid, title, url, "userId") VALUES
  ('${uuid(11)}', 'My site', 'https://example.com/1', 1),
  ('${uuid(12)}', NULL, 'https://example.com/2', 1),
  ('${uuid(13)}', 'Asami', 'https://example.com/3', 2),
  ('${uuid(14)}', 'Bolin', 'https://example.com/4', 6);

INSERT INTO "Meme" (title, url, resource, "authorId", active, flagged, "createdAt", "updatedAt")
SELECT 'Meme ' || i, CASE WHEN i = 7 THEN NULL WHEN i = 8 THEN 'https://example.com/8.mp4' ELSE 'https://example.com/' || i || '.png' END,
  'URL', 1 + i % 6, i NOT IN (3, 5), i IN (4, 5), '2024-02-01 00:00:00.123456+00'::timestamptz + i / 2 * interval '1 hour',
  CASE WHEN i % 2 = 0 THEN '2024-03-01 00:00:00+00'::timestamptz END
FROM generate_series(1, 27) i;
UPDATE "Meme" SET title = '"><b>Tom & ''Jerry''</b> 🍭' WHERE id = 6;

INSERT INTO "UserMemeLike" ("userId", "memeId", "createdAt")
SELECT u, m, '2024-02-02 00:00:00+00' FROM generate_series(1, 6) u, generate_series(1, 27) m WHERE (u * 5 + m * 3) % 7 < 3;

INSERT INTO "Comment" (text, active, edited, "memeId", "userId", "createdAt", "updatedAt")
SELECT 'Comment ' || i || ' 💬', i % 5 <> 0, i % 4 = 0, 1 + i % 9, 1 + i % 6, '2024-02-03 00:00:00.5+00'::timestamptz + i * interval '1 minute', NULL
FROM generate_series(1, 36) i;

INSERT INTO "Conversation" (convid, "createdAt") VALUES
  ('${uuid(1)}', '2024-04-01 00:00:00+00'), ('${uuid(2)}', '2024-04-02 00:00:00+00'), ('${uuid(3)}', '2024-04-03 00:00:00+00'),
  ('${uuid(4)}', '2024-04-04 00:00:00+00'), ('${uuid(5)}', '2024-04-05 00:00:00+00');
INSERT INTO "_ConversationToUser" ("A", "B") VALUES (1, 1), (1, 2), (2, 1), (3, 1), (3, 6), (4, 1), (4, 3), (5, 2), (5, 3);

-- Several have the same time, or only differ by less than JavaScript can see
INSERT INTO "Message" ("convId", "userId", "recipientId", content, "fromSelf", read, "createdAt")
SELECT '${uuid(1)}', 1 + i % 2, 2 - i % 2, 'Message ' || i, false, i < 60, '2024-04-01 00:00:00+00'::timestamptz + i / 4 * interval '1 microsecond' * 300
FROM generate_series(1, 70) i;
INSERT INTO "Message" ("convId", "userId", "recipientId", content, "fromSelf", read, "createdAt") VALUES
  ('${uuid(2)}', 1, 1, 'Note', true, false, '2024-04-02 00:00:00+00'),
  ('${uuid(3)}', 6, 1, 'Hi 👋', false, false, '2024-04-03 00:00:00+00'),
  ('${uuid(3)}', 1, 6, 'Hello', false, false, '2024-04-03 00:00:01+00'),
  ('${uuid(5)}', 3, 2, 'Private', false, false, '2024-04-05 00:00:00+00'),
  (NULL, 2, 1, 'From before conversations', false, false, '2023-01-01 00:00:00+00');

INSERT INTO "Session" (id, sid, data, "expiresAt") VALUES ${sessions};
`;
