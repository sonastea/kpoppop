import { createServer, IncomingMessage, request as httpRequest, ServerResponse } from 'http';
import https from 'https';
import { AddressInfo } from 'net';
import * as fc from 'fast-check';
import { vi } from 'vitest';

/** What a server of somebody else can do to us. */
export type Reply =
  | { kind: 'reply'; status: number; body: string; type?: string; headers?: object }
  /** Accepts the request, and then nothing. */
  | { kind: 'hang' }
  /** Starts to respond, and never gets to the end of it. */
  | { kind: 'stall'; body: string }
  /** Closes the connection instead of responding. */
  | { kind: 'reset' }
  /** Closes the connection halfway through the response. */
  | { kind: 'cut'; body: string };

export const json = (body: unknown, status = 200) => ({
  kind: 'reply' as const,
  status,
  body: JSON.stringify(body),
  type: 'application/json',
});

export const send = (res: ServerResponse, reply: Reply) => {
  switch (reply.kind) {
    case 'reply':
      res.writeHead(reply.status, { 'Content-Type': reply.type ?? 'text/html', ...reply.headers });
      return res.end([204, 304].includes(reply.status) ? undefined : reply.body);
    case 'hang':
      return;
    case 'stall':
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': 1000 });
      return res.write(reply.body || ' ');
    case 'reset':
      return res.socket.destroy();
    case 'cut':
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': 1000 });
      return res.write(reply.body || ' ', () => res.socket.destroy());
  }
};

/** Everything but the response that was asked for. */
export const badReply: fc.Arbitrary<Reply> = fc.oneof(
  fc.constantFrom<Reply>(
    { kind: 'hang' },
    { kind: 'reset' },
    { kind: 'stall', body: '{"id":' },
    { kind: 'cut', body: '{"id":"1"' },
    { kind: 'cut', body: '' }
  ),
  // Valid JSON, but not an object
  fc.constantFrom<unknown>(null, true, 0, '', 'text', [], [[]]).map((body) => json(body)),
  // Not JSON at all, like the page that Cloudflare shows
  fc
    .constantFrom('', '<!doctype html><title>Just a moment...</title>', '{', '\0', 'access_token=a')
    .map((body): Reply => ({ kind: 'reply', status: 200, body })),
  // An error, whatever it says
  fc
    .record({
      status: fc.constantFrom(204, 400, 403, 404, 408, 429, 500, 502, 503, 504, 520, 522),
      body: fc.constantFrom('', '<html>', 'null', '{}', '{"message":"error","code":0}'),
    })
    .map((reply): Reply => ({ kind: 'reply', ...reply }))
);

type Handler = (request: {
  host: string;
  path: string;
  req: IncomingMessage;
  body: string;
}) => Reply | Promise<Reply>;

/**
 * Stands in for the servers of others. What our code sends goes over a real connection, only to
 * this computer instead of to them. Nothing in a test can reach the internet with this.
 */
export const createOutside = async () => {
  let handler: Handler;
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      const [, host, path] = /^\/([^/]+)(\/.*)$/.exec(req.url);
      send(res, await handler({ host, path, req, body }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    port,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },

    /** Until the end of the test. Time goes a lot faster, because some of them never respond. */
    respond: (handle: Handler) => {
      handler = handle;
      const { fetch } = globalThis;
      if (!vi.isMockFunction(fetch)) {
        vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
          const { host, hostname, pathname, search } = new URL(`${input}`);
          if (hostname === '127.0.0.1') return fetch(input, init);
          return fetch(`http://127.0.0.1:${port}/${host}${pathname}${search}`, init);
        });
        vi.spyOn(https, 'request').mockImplementation(((options: any) =>
          httpRequest({
            ...options,
            host: '127.0.0.1',
            port,
            path: `/${options.host}${options.path}`,
          })) as any);
        const { timeout } = AbortSignal;
        vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
          if (ms > 30_000) throw new Error('Nobody waits that long');
          return timeout.call(AbortSignal, ms / 40);
        });
      }
    },
  };
};

/** Fails when it takes longer than anybody would wait. */
export const within = async <T>(ms: number, promise: PromiseLike<T>): Promise<T> => {
  let timer: NodeJS.Timeout;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Still waiting after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
};
