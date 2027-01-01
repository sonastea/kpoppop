import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy } from 'passport-discord-auth';
import { env } from 'src/env';
import { DiscordAuthService, isDiscordId } from '../discord.service';

type Callback = (error: unknown, data?: string) => void;
type RequestOptions = {
  host: string;
  path: string;
  method: string;
  headers: Record<string, string>;
};

/**
 * Replaces how the library sends requests. That never stops waiting for a response, and throws
 * where nothing can catch it when the response isn't an object, which would stop the server.
 */
const sendRequest = async (
  _library: unknown,
  { host, path, method, headers }: RequestOptions,
  body: string | null,
  callback: Callback
) => {
  const send = async (): Promise<Parameters<Callback>> => {
    try {
      const ownHeaders = ['authorization', 'content-type', 'user-agent'];
      const response = await fetch(`https://${host}${path}`, {
        method,
        // Others, like the length, are up to `fetch`
        headers: Object.entries(headers).filter(([name]) =>
          ownHeaders.includes(name.toLowerCase())
        ),
        body: body || undefined,
        // Would send our secret and their code to wherever it leads
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      const data = await response.text();
      if (!response.ok) return [{ statusCode: response.status, data }];
      const json = JSON.parse(data);
      if (!json || typeof json !== 'object') throw new Error('The response is not an object');
      return [null, data];
    } catch (error) {
      return [error];
    }
  };
  callback(...(await send()));
};

@Injectable()
export class DiscordStrategy extends PassportStrategy(Strategy, 'discord') {
  constructor(private readonly discordService: DiscordAuthService) {
    super({
      clientId: env('DISCORD_CLIENT_ID'),
      clientSecret: env('DISCORD_CLIENT_SECRET'),
      callbackUrl: env('DISCORD_CALLBACK_URL'),
      scope: ['email', 'identify', 'guilds'],
      // Only for who started here, or a link of somebody else could log them in to that account
      state: true,
      // Nothing uses their servers, so not getting those shouldn't stop anybody
      fetchScope: false,
    });
    Object.assign((this as any)._oauth2, { _executeRequest: sendRequest });
  }

  async validate(accessToken: unknown, refreshToken: unknown, { id }: Profile) {
    if (typeof accessToken !== 'string' || !isDiscordId(id))
      throw new Error('Discord did not say who it is');

    return this.discordService.validateUser({
      discordId: id,
      accessToken,
      refreshToken: typeof refreshToken === 'string' ? refreshToken : null,
    });
  }
}
