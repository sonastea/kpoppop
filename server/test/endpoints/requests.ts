import type { Send } from './server';
import { CONVERSATION, OTHERS_CONVERSATION, SOCIAL_LINK } from './seed';

const NOT_NUMBERS = ['abc', '1abc', '0', '-1', '1.9', '2147483648', '99999999999999999999'];
/** Visible, visible without a picture, hidden, flagged, both, and one that doesn't exist. */
const MEMES = ['1', '7', '3', '4', '5', '999'];

const all = (method: string, urls: string[], bodies: unknown[] = [undefined]): Send[] =>
  urls.flatMap((url) => bodies.map((body) => ({ method, url, body })));
const memes = (method: string, path: string, bodies?: unknown[]) =>
  all(
    method,
    [...MEMES, ...NOT_NUMBERS].map((id) => path.replace(':id', id)),
    bodies
  );

const image = (content: string, name = 'a.png', type = 'image/png', field = 'file') => [
  { field, name, type, content },
];
const submit = (body: object, files: Send['files']): Send => ({
  method: 'POST',
  url: '/meme/submit',
  body,
  files,
});

const MODERATE = [
  { username: 'korra' },
  { userId: 2 },
  { username: 'banned', userId: 5 },
  { username: 'korra', userId: 2 },
  { userId: 3 },
  { username: 'nobody' },
  { userId: 999 },
  { userId: '1' },
  { userId: null },
  { username: '' },
  { username: { contains: 'k' } },
  { username: ['korra'] },
  {},
];

const login = (username: string, password = 'password'): Send => ({
  method: 'POST',
  url: '/user/login',
  body: { username, password },
});
const account = { email: 'new@example.com', password: 'password', recaptcha: 'solved' };

const SESSION: Send = { method: 'GET', url: '/auth/session' };
const LOGOUT: Send = { method: 'POST', url: '/user/logout' };
const discordLogin = (code: string): Send => ({
  method: 'GET',
  url: `/auth/discord/redirect?code=${code}`,
});
const LINKED: Send = { method: 'GET', url: '/auth/discord/linked' };

/** What is sent as every visitor. Several requests after another when it's a list. */
export const REQUESTS: (Send | Send[])[] = [
  { method: 'GET', url: '/' },

  // Logging in and out
  SESSION,
  LOGOUT,
  [LOGOUT, SESSION, LOGOUT],
  [login('korra'), SESSION, LOGOUT, SESSION],
  login('korra', 'wrong'),
  login('nobody'),
  // Doesn't have a password
  login('bolin'),
  login('banned'),
  login('mako'),
  ...all('POST', ['/user/login'], [undefined, { username: { contains: 'k' }, password: ['a'] }]),
  ...all(
    'POST',
    ['/user/register'],
    [
      { ...account, username: 'new' },
      { ...account, username: 'new', role: 'ADMIN', id: 50 },
      { ...account, username: 'korra' },
      { ...account, username: 'new', email: 'korra@example.com' },
      { ...account, username: 'KORRA' },
      { ...account, username: '' },
      { ...account, username: 'new', recaptcha: 'wrong' },
      { ...account },
      { ...account, username: 'new', email: undefined },
      { ...account, username: 'new', email: null },
      { ...account, username: 'new', password: undefined },
      { ...account, username: { set: 'new' } },
      { ...account, username: 5 },
      { ...account, username: 'n\u0000w' },
      undefined,
    ]
  ),

  // Discord
  { method: 'GET', url: '/auth/discord/login' },
  [discordLogin('bolin'), SESSION, LINKED],
  [discordLogin('new'), SESSION, LINKED],
  [discordLogin('stranger'), SESSION, LINKED, SESSION],
  [
    discordLogin('korra'),
    LINKED,
    { method: 'PUT', url: '/auth/discord/link', body: { username: 'korra' } },
    SESSION,
    LINKED,
  ],
  [
    discordLogin('stranger'),
    {
      method: 'POST',
      url: '/auth/discord/register',
      body: { username: 'stranger', email: 'stranger@example.com', role: 'ADMIN' },
    },
    SESSION,
    LINKED,
  ],
  [
    discordLogin('unverified'),
    { method: 'PUT', url: '/auth/discord/link', body: { username: 'korra' } },
  ],
  [
    discordLogin('nomail'),
    LINKED,
    { method: 'PUT', url: '/auth/discord/link', body: { username: 'korra' } },
  ],
  LINKED,
  ...all('PUT', ['/auth/discord/link'], [{ username: 'korra' }, { username: 'bolin' }, {}]),
  [
    discordLogin('korra'),
    // Needs the username of that email
    { method: 'PUT', url: '/auth/discord/link', body: { username: 'asami' } },
    { method: 'PUT', url: '/auth/discord/link', body: {} },
  ],
  ...all(
    'POST',
    ['/auth/discord/register'],
    [
      { username: 'new', email: 'new@example.com' },
      { username: 'korra', email: 'new@example.com' },
      { username: 'new', email: 'korra@example.com' },
      { username: 'new' },
      { username: 'korra' },
      { email: 'new@example.com' },
      { email: 'korra@example.com' },
      { username: ['new'], email: { a: 1 } },
      {},
    ]
  ),

  // Posts
  ...all(
    'POST',
    ['/meme/posts'],
    [0, 21, 6, 3, 5, 1, 999, -1, '20', 'abc', null, 1.5, 2147483648, undefined, { gt: 3 }].map(
      (cursor) => ({ cursor })
    )
  ),
  { method: 'GET', url: '/meme/popular' },
  ...memes('GET', '/meme/:id'),
  ...memes('GET', '/meme/:id/preview'),
  ...all('GET', ['/meme/6/preview', '/meme/8/preview', '/meme/6']),
  ...memes('GET', '/meme/likes/:id'),
  ...memes('GET', '/meme/liked/:id'),
  ...memes('PUT', '/meme/like/:id'),
  ...memes('DELETE', '/meme/like/:id'),
  ...['2', '8'].map((id): Send[] => [
    { method: 'PUT', url: `/meme/like/${id}` },
    { method: 'GET', url: `/meme/liked/${id}` },
    { method: 'GET', url: `/meme/likes/${id}` },
    { method: 'PUT', url: `/meme/like/${id}` },
    { method: 'DELETE', url: `/meme/like/${id}` },
    { method: 'GET', url: `/meme/likes/${id}` },
    { method: 'DELETE', url: `/meme/like/${id}` },
    { method: 'GET', url: `/meme/liked/${id}` },
  ]),
  ...memes('PUT', '/meme/remove/:id'),
  ...all('PUT', ['/meme/remove/6', '/meme/remove/2', '/meme/remove/12']),
  ...memes('PUT', '/meme/toggle/:id'),
  ...all(
    'PUT',
    ['/meme/hide_meme', '/meme/show_meme'],
    [...MEMES, 2, 'abc', null, undefined, '2147483648'].map((memeId) => ({ memeId }))
  ),
  submit({ title: 'New' }, image('0.1')),
  submit({ title: 'New' }, image('0.3')),
  submit({ title: 'New' }, image('0.9')),
  submit({ title: 'New' }, image('0.1', 'a.gif', 'image/gif')),
  submit({ title: 'New' }, image('0.1', 'a.mp4', 'video/mp4')),
  submit({ title: 'New' }, image('not a number', 'noextension', 'image/jpeg')),
  submit({ title: 'New 🍭', url: 'https://example.com/x.png', flagged: 'true' }, image('0.1')),
  submit({ title: 'New', url: '', authorId: '3', active: 'true', id: '9' }, image('0.1')),
  submit({ title: 'a'.repeat(320), url: '' }, image('0.1')),
  submit({ title: 'a'.repeat(321), url: '' }, image('0.1')),
  submit({ url: '' }, image('0.1')),
  submit({ title: 'New', url: 'https://example.com/x.png' }, image('0.1', 'a', 'image/png', 'no')),
  { method: 'POST', url: '/meme/submit', body: { title: 'New', url: 'https://example.com/x.png' } },

  // Comments
  ...memes('GET', '/meme/comment/:id'),
  ...memes('GET', '/meme/comments/:id'),
  ...memes('POST', '/meme/comment/:id', [{ comment: 'New 💬' }]),
  ...all(
    'POST',
    ['/meme/comment/1'],
    [
      '',
      'a'.repeat(640),
      'a'.repeat(641),
      null,
      undefined,
      5,
      true,
      ['a'],
      { set: 'a' },
      'a\u0000',
    ].map((comment) => ({ comment }))
  ),
  // Comments 1 to 6 are of different users, and nobody sees 5
  ...['1', '2', '5', '6', '11', '999', ...NOT_NUMBERS].flatMap((id): Send[] => [
    { method: 'PUT', url: `/meme/edit/${id}`, body: { comment: 'Edited' } },
    { method: 'DELETE', url: `/meme/delete/${id}` },
    { method: 'PUT', url: `/meme/delete/${id}` },
  ]),
  ...all(
    'PUT',
    ['/meme/edit/1', '/meme/edit/6'],
    ['', 'a'.repeat(641), null, undefined, 5, { set: 'a' }].map((comment) => ({ comment }))
  ),

  // Reports
  ...all(
    'POST',
    ['/meme/report'],
    [
      { id: 1, description: 'Bad' },
      { id: 999, description: 'Bad' },
      { id: '1', description: 'Bad' },
      { id: 1 },
      { id: null, description: 'Bad' },
      { description: 'Bad' },
      { id: 1, description: 5 },
    ]
  ),
  ...all(
    'POST',
    ['/user/report_comment'],
    [
      { commentId: 1, description: 'Bad' },
      { commentId: 999, description: 'Bad' },
      { commentId: '1', description: 'Bad' },
      { commentId: 1 },
      { description: 'Bad' },
    ]
  ),
  ...all(
    'POST',
    ['/user/report'],
    [
      { user: { id: 2, username: 'asami' }, description: 'Bad' },
      { user: { id: 2, username: 'somebody else' }, description: '' },
      { user: { id: 999, username: 'nobody' }, description: 'Bad' },
      { user: { id: '2', username: 'asami' }, description: 'Bad' },
      { user: { id: 2 }, description: 'Bad' },
      { user: { username: 'asami' }, description: 'Bad' },
      { user: { id: 2, username: 'asami' } },
      { description: 'Bad' },
    ]
  ),

  // Users
  ...['korra', 'asami', 'banned', 'bolin', 'nobody', 'KORRA', '%F0%9F%8D%AD', 'a%00'].flatMap(
    (name) => all('GET', [`/user/${name}`, `/user/exists-${name}`])
  ),
  ...['1', '2', '5', '6', '999', ...NOT_NUMBERS].flatMap((id) => all('GET', [`/user/id-${id}`])),
  { method: 'GET', url: '/user/profile/settings' },
  ...all(
    'POST',
    ['/user/update_profile'],
    [
      { displayname: 'New name 🍭' },
      { displayname: '' },
      { displayname: null },
      { displayname: 5 },
      { displayname: { set: 'a' } },
      { displayname: ['a'] },
      { displayname: 'New', role: 'ADMIN', id: 9, username: 'other' },
      {},
    ]
  ),
  ...[{ displayname: 'New name' }, {}].map(
    (body): Send => ({
      method: 'POST',
      url: '/user/update_profile',
      body,
      files: [
        ...image('1', 'banner.png', 'image/png', 'banner'),
        ...image('1', 'photo.JPG', 'image/jpeg', 'photo'),
      ],
    })
  ),
  ...all(
    'PUT',
    ['/user/add_social'],
    [
      { title: 'New', url: 'https://example.com/new' },
      { url: 'http://example.com/new' },
      { title: null, url: 'https://example.com/new' },
      { title: 5, url: 'https://example.com/new' },
      { title: { set: 'a' }, url: 'https://example.com/new' },
      { title: 'New', url: 'javascript:alert(1)' },
      { title: 'New', url: 5 },
      { title: 'New' },
      { title: 'New', url: ['https://example.com/new'] },
    ]
  ),
  ...all(
    'DELETE',
    ['/user/delete_social'],
    [
      SOCIAL_LINK.korra,
      SOCIAL_LINK.asami,
      SOCIAL_LINK.bolin,
      OTHERS_CONVERSATION,
      'not-a-uuid',
      '',
      null,
      undefined,
      5,
      { not: SOCIAL_LINK.korra },
      [SOCIAL_LINK.korra],
    ].map((uuid) => ({ uuid }))
  ),
  ...all(
    'PUT',
    ['/user/mod_user', '/user/unmod_user', '/user/ban_user', '/user/unban_user'],
    MODERATE
  ),
  [
    { method: 'PUT', url: '/user/ban_user', body: { username: 'admin' } },
    { method: 'PUT', url: '/user/ban_user', body: { username: 'moderator' } },
    { method: 'PUT', url: '/user/unban_user', body: { username: 'moderator' } },
  ],

  // Messages
  { method: 'GET', url: '/user/messages/unread' },
  { method: 'GET', url: '/user/messages/recent' },
  ...[CONVERSATION.korraAsami, CONVERSATION.discord, OTHERS_CONVERSATION, 'not-a-uuid'].flatMap(
    (convid) =>
      ['70', '60', '41', '6', '1', '72', '73', '999', 'abc', '0', '9007199254740991'].map(
        (before): Send => ({ method: 'GET', url: `/user/messages/${convid}?before=${before}` })
      )
  ),
  { method: 'GET', url: `/user/messages/${CONVERSATION.notes}?before=71` },
  { method: 'GET', url: `/user/messages/${CONVERSATION.notes}` },
];
