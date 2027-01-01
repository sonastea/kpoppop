import { Context, ContextOf, On, Once } from 'necord';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { minutes, seconds } from '@nestjs/throttler';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  Client,
  EmbedBuilder,
  MessageFlags,
  TextChannel,
} from 'discord.js';
import { setTimeout } from 'timers/promises';
import { env } from 'src/env';
import { messageOf } from 'src/errors';
import { LimitsService } from 'src/limits/limits.service';
import { MemeService } from 'src/meme/meme.service';
import { MAX_ID } from 'src/validation';
import { pgListenerProvider } from '../database/pg-listener.service';

type NewMeme = { id: number; title: string; url: string | null; authorId: number };

/** The most that Discord allows. */
const MAX_TITLE = 256;

/** Discord refuses the whole message when it's too long, blank, or ends in half of an emoji. */
const titleOf = (title: string) =>
  title
    .slice(0, MAX_TITLE)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim() || 'Untitled';

const isId = (id: number) => Number.isInteger(id) && id >= 1 && id <= MAX_ID;

/** The buttons below a meme, without the one that was used last. */
const buttons = (used?: string) =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('APPROVE')
      .setLabel('APPROVE')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(used === 'APPROVE'),
    new ButtonBuilder()
      .setCustomId('DENY')
      .setLabel('DENY')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(used === 'DENY')
  );

/**
 * Asks moderators to look at memes. Every process of the server has a bot that hears about
 * everything, so they agree on which one handles it. Whatever goes wrong here stays here, because
 * nobody else catches it and that would stop the server.
 */
@Injectable()
export class BotGateway {
  private readonly logger = new Logger(BotGateway.name);
  /** On top of the ones by the library, which are right after each other. */
  private readonly retryDelays = [seconds(2), seconds(15), minutes(1)];

  constructor(
    private readonly client: Client,
    private readonly listener: pgListenerProvider,
    private readonly memeService: MemeService,
    private readonly limits: LimitsService
  ) {
    this.listener.subscriber.notifications.on('new_meme', (meme) => this.askForApproval(meme));
  }

  async askForApproval(meme: NewMeme) {
    try {
      const { id, title, url, authorId } = meme;
      if (!(await this.limits.claim(`new_meme:${id}`, minutes(5)))) return;
      this.logger.log(`Asking for approval of meme ${id}`);

      const embed = new EmbedBuilder()
        .setColor('#f45990')
        .setTitle(titleOf(title))
        .setImage(url)
        .setURL(url)
        .addFields(
          { name: 'authorId: ', value: `${authorId}`, inline: true },
          { name: 'memeId: ', value: `${id}`, inline: true }
        );
      await this.retry(async () => {
        const channel = await this.client.channels.fetch(env('DISCORD_CHANNEL_ID'));
        const message = await (channel as TextChannel).send({
          embeds: [embed],
          components: [buttons()],
          // Discord doesn't post it again when only its response got lost, or when another process
          // sent it because Redis is down
          nonce: `meme-${id}`,
          enforceNonce: true,
        });
        if (!message?.id) throw new Error('There is no message');
      });
    } catch (error) {
      this.logger.error(`Unable to ask for approval of meme ${meme?.id}: ${messageOf(error)}`);
    }
  }

  private async retry(send: () => Promise<void>) {
    for (const delay of this.retryDelays) {
      try {
        return await send();
      } catch (error) {
        this.logger.warn(`Trying again in ${delay}ms: ${messageOf(error)}`);
        await setTimeout(delay);
      }
    }
    await send();
  }

  @Once('clientReady')
  async onReady(@Context() [client]: ContextOf<'clientReady'>): Promise<void> {
    this.logger.log(`KpoppopBot is now online as ${client.user.tag}!`);
  }

  @On('interactionCreate')
  async onButtonInteract(@Context() [interaction]: ContextOf<'interactionCreate'>) {
    // Only listen to button interactions
    if (!interaction.isButton()) return;

    try {
      if (!(await this.limits.claim(`interaction:${interaction.id}`, minutes(5)))) return;
      await this.moderate(interaction as unknown as ButtonInteraction);
    } catch (error) {
      this.logger.error(`Unable to handle ${interaction.customId}: ${messageOf(error)}`);
    }
  }

  private async moderate(interaction: ButtonInteraction) {
    const { customId } = interaction;
    if (customId !== 'APPROVE' && customId !== 'DENY') return;
    const flags = MessageFlags.Ephemeral;

    // From Discord with every press. Members in its cache can be missing, or have old roles.
    const member = interaction.inCachedGuild() ? interaction.member : undefined;
    if (!member?.roles.cache.some(({ name }) => ['Administrator', 'Moderator'].includes(name))) {
      await interaction.reply({ content: 'You do not have the required role!', flags });
      return;
    }

    const field = interaction.message.embeds[0]?.fields.find(({ name }) => /memeId/.test(name));
    const memeId = Number(field?.value);
    if (!isId(memeId)) {
      await interaction.reply({ content: 'It’s unclear which meme this is.', flags });
      return;
    }

    // Discord only waits 3 seconds, and the database can take longer. When this fails they see
    // that it didn't work, so then nothing should change.
    await interaction.deferUpdate();
    this.logger.log(`[${member.displayName}:${member.id}] ${customId} memeId:${memeId}`);
    const isApproved = customId === 'APPROVE';
    try {
      await this.memeService.setVisible(memeId, isApproved);
    } catch (error) {
      const isKnown = error instanceof HttpException;
      if (!isKnown) this.logger.error(`Unable to ${customId} meme ${memeId}: ${messageOf(error)}`);
      const content = isKnown
        ? error.message
        : `Unable to change meme ${memeId}. Please try again later.`;
      await interaction.followUp({ content, flags });
      return;
    }

    const content = `${member.displayName} ${isApproved ? 'approved' : 'denied'} memeId: ${memeId}`;
    try {
      await interaction.editReply({ content, components: [buttons(customId)] });
    } catch (error) {
      // The message still looks like nobody decided
      this.logger.error(`Unable to show that ${content}: ${messageOf(error)}`);
      await interaction.followUp({ content, flags });
    }
  }
}
