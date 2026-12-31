import { Context, ContextOf, On, Once } from 'necord';
import { Injectable, Logger } from '@nestjs/common';
import { minutes } from '@nestjs/throttler';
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
import { LimitsService } from 'src/limits/limits.service';
import { MemeService } from 'src/meme/meme.service';
import { pgListenerProvider } from '../database/pg-listener.service';

type NewMeme = { id: number; title: string; url: string | null; authorId: number };

/** The most that Discord allows. */
const MAX_TITLE = 256;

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

  constructor(
    private readonly client: Client,
    private readonly listener: pgListenerProvider,
    private readonly memeService: MemeService,
    private readonly limits: LimitsService
  ) {
    this.listener.subscriber.notifications.on('new_meme', (meme) => this.askForApproval(meme));
  }

  async askForApproval({ id, title, url, authorId }: NewMeme) {
    try {
      if (!(await this.limits.claim(`new_meme:${id}`, minutes(5)))) return;
      this.logger.log(`Asking for approval of meme ${id}`);

      const embed = new EmbedBuilder()
        .setColor('#f45990')
        .setTitle(title.slice(0, MAX_TITLE))
        .setImage(url)
        .setURL(url)
        .addFields(
          { name: 'authorId: ', value: `${authorId}`, inline: true },
          { name: 'memeId: ', value: `${id}`, inline: true }
        );
      const channel = await this.client.channels.fetch(process.env.DISCORD_CHANNEL_ID);
      await (channel as TextChannel).send({ embeds: [embed], components: [buttons()] });
    } catch (error) {
      this.logger.error(`Unable to ask for approval of meme ${id}: ${error.message}`);
    }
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
      this.logger.error(`Unable to handle ${interaction.customId}: ${error.message}`);
    }
  }

  private async moderate(interaction: ButtonInteraction) {
    const { customId } = interaction;
    if (customId !== 'APPROVE' && customId !== 'DENY') return;
    const reply = (content: string) =>
      interaction.reply({ content, flags: MessageFlags.Ephemeral });

    // Check if user is authorized to approve or deny the approvals list.
    const user = (interaction.channel as TextChannel).members.get(interaction.user.id);
    if (!user?.roles.cache.some(({ name }) => ['Administrator', 'Moderator'].includes(name))) {
      await reply('You do not have the required role!');
      return;
    }

    const memeId = parseInt(interaction.message.embeds[0].fields[1].value);
    this.logger.log(`[${user.displayName}:${user.id}] ${customId} memeId:${memeId}`);
    const isApproved = customId === 'APPROVE';
    try {
      await this.memeService.updateMeme({
        where: { id: memeId },
        data: { active: isApproved, flagged: !isApproved },
      });
    } catch (error) {
      if (error.code !== 'P2025') throw error;
      await reply(`Meme ${memeId} doesn’t exist anymore.`);
      return;
    }

    await interaction.update({
      content: `${user.displayName} ${isApproved ? 'approved' : 'denied'} memeId: ${memeId}`,
      components: [buttons(customId)],
    });
  }
}
