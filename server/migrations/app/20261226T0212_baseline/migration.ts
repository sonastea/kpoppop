#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/f5bdeb2e4e59d04a66591036b1dc5b3e3d5ff45b4ded3c73551a986da0b10dc4/contract';
import endContract from '../../snapshots/f5bdeb2e4e59d04a66591036b1dc5b3e3d5ff45b4ded3c73551a986da0b10dc4/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  rawSql,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'kpoppop' }),
      this.createSchema({ schema: 'public' }),
      this.createNativeEnumType({
        schema: 'kpoppop',
        typeName: 'MemeResource',
        members: ['URL', 'PATH'],
      }),
      this.createNativeEnumType({
        schema: 'kpoppop',
        typeName: 'Role',
        members: ['USER', 'MODERATOR', 'ADMIN'],
      }),
      this.createNativeEnumType({
        schema: 'kpoppop',
        typeName: 'UserStatus',
        members: ['ACTIVE', 'BANNED', 'SUSPENDED'],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'Comment',
        columns: [
          col('active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1' },
          }),
          col('edited', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('memeId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('text', 'character varying(640)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 640 } },
          }),
          col('updatedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-date@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'Conversation',
        columns: [
          col('convid', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1' },
          }),
          col('flagged', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'BIGSERIAL', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'DiscordUser',
        columns: [
          col('accessToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('discordId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('refreshToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'EmailToken',
        columns: [
          col('active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('token', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['token'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'Meme',
        columns: [
          col('active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('authorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1' },
          }),
          col('flagged', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('path', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('resource', '"kpoppop"."MemeResource"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'kpoppop.MemeResource' } },
          }),
          col('title', 'character varying(320)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 320 } },
          }),
          col('updatedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-date@1' } }),
          col('updatedBy', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('url', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'Message',
        columns: [
          col('content', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('convId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1' },
          }),
          col('fromSelf', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'BIGSERIAL', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
          col('read', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('recipientId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'ReportComment',
        columns: [
          col('commentId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'BIGSERIAL', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
          col('reporterId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'ReportMeme',
        columns: [
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'BIGSERIAL', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
          col('memeId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('reporterId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'ReportUser',
        columns: [
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'BIGSERIAL', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
          col('reporterId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('username', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'Session',
        columns: [
          col('data', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sid', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'SocialMedia',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('title', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('uuid', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'User',
        columns: [
          col('banner', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1' },
          }),
          col('displayname', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('emailVerified', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('password', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('photo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('refreshtoken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('role', '"kpoppop"."Role"', {
            notNull: true,
            default: lit('USER'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'kpoppop.Role' } },
          }),
          col('status', '"kpoppop"."UserStatus"', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'kpoppop.UserStatus' } },
          }),
          col('updatedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-date@1' } }),
          col('username', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: 'UserMemeLike',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('memeId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-date@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'kpoppop',
        table: '_ConversationToUser',
        columns: [
          col('A', 'int8', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
          col('B', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['A', 'B'], { name: '_ConversationToUser_AB_pkey' })],
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'Comment',
        index: 'Comment_memeId_idx',
        columns: ['memeId'],
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'Conversation',
        index: 'Conversation_convid_key',
        columns: ['convid'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'DiscordUser',
        index: 'DiscordUser_discordId_key',
        columns: ['discordId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'DiscordUser',
        index: 'DiscordUser_userId_key',
        columns: ['userId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'EmailToken',
        index: 'EmailToken_token_key',
        columns: ['token'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'Meme',
        index: 'Meme_authorId_idx',
        columns: ['authorId'],
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'Message',
        index: 'Message_convId_createdAt_idx',
        columns: ['convId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'Message',
        index: 'Message_recipientId_read_idx',
        columns: ['recipientId', 'read'],
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'Session',
        index: 'Session_sid_key',
        columns: ['sid'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'SocialMedia',
        index: 'SocialMedia_userId_idx',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'SocialMedia',
        index: 'SocialMedia_uuid_key',
        columns: ['uuid'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'User',
        index: 'User_email_key',
        columns: ['email'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'User',
        index: 'User_username_key',
        columns: ['username'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'UserMemeLike',
        index: 'UserMemeLike_memeId_idx',
        columns: ['memeId'],
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: 'UserMemeLike',
        index: 'UserMemeLike_userId_memeId_key',
        columns: ['userId', 'memeId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'kpoppop',
        table: '_ConversationToUser',
        index: '_ConversationToUser_B_index',
        columns: ['B'],
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'Comment',
        foreignKey: {
          name: 'Comment_memeId_fkey',
          columns: ['memeId'],
          references: { schema: 'kpoppop', table: 'Meme', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'Comment',
        foreignKey: {
          name: 'Comment_userId_fkey',
          columns: ['userId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'DiscordUser',
        foreignKey: {
          name: 'DiscordUser_userId_fkey',
          columns: ['userId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'Meme',
        foreignKey: {
          name: 'Meme_authorId_fkey',
          columns: ['authorId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'Message',
        foreignKey: {
          name: 'Message_convId_fkey',
          columns: ['convId'],
          references: { schema: 'kpoppop', table: 'Conversation', columns: ['convid'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'Message',
        foreignKey: {
          name: 'Message_recipientId_fkey',
          columns: ['recipientId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'Message',
        foreignKey: {
          name: 'Message_userId_fkey',
          columns: ['userId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'ReportComment',
        foreignKey: {
          name: 'ReportComment_commentId_fkey',
          columns: ['commentId'],
          references: { schema: 'kpoppop', table: 'Comment', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'ReportComment',
        foreignKey: {
          name: 'ReportComment_reporterId_fkey',
          columns: ['reporterId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'ReportMeme',
        foreignKey: {
          name: 'ReportMeme_memeId_fkey',
          columns: ['memeId'],
          references: { schema: 'kpoppop', table: 'Meme', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'ReportMeme',
        foreignKey: {
          name: 'ReportMeme_reporterId_fkey',
          columns: ['reporterId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'ReportUser',
        foreignKey: {
          name: 'ReportUser_reporterId_fkey',
          columns: ['reporterId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'ReportUser',
        foreignKey: {
          name: 'ReportUser_userId_fkey',
          columns: ['userId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'SocialMedia',
        foreignKey: {
          name: 'SocialMedia_userId_fkey',
          columns: ['userId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'UserMemeLike',
        foreignKey: {
          name: 'UserMemeLike_memeId_fkey',
          columns: ['memeId'],
          references: { schema: 'kpoppop', table: 'Meme', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: 'UserMemeLike',
        foreignKey: {
          name: 'UserMemeLike_userId_fkey',
          columns: ['userId'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: '_ConversationToUser',
        foreignKey: {
          name: '_ConversationToUser_B_fkey',
          columns: ['B'],
          references: { schema: 'kpoppop', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'kpoppop',
        table: '_ConversationToUser',
        foreignKey: {
          name: '_ConversationToUser_A_fkey',
          columns: ['A'],
          references: { schema: 'kpoppop', table: 'Conversation', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      // Tells the Discord bot about posts to approve. The contract can't describe triggers.
      rawSql({
        id: 'trigger.Meme.new_meme_insert',
        label: 'Create trigger "new_meme_insert" on "Meme"',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          {
            description: 'create function "notify_new_meme"',
            sql: `CREATE OR REPLACE FUNCTION "kpoppop".notify_new_meme()
  RETURNS trigger AS $$
BEGIN
  PERFORM pg_notify('new_meme', row_to_json(NEW)::text);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql`,
          },
          {
            description: 'create trigger "new_meme_insert"',
            sql: `CREATE TRIGGER new_meme_insert AFTER INSERT ON "kpoppop"."Meme"
  FOR EACH ROW
  WHEN (NEW.flagged IS TRUE)
  EXECUTE FUNCTION "kpoppop".notify_new_meme()`,
          },
        ],
        postcheck: [
          {
            description: 'trigger "new_meme_insert" exists',
            sql: `SELECT EXISTS (
  SELECT 1 FROM pg_trigger
  WHERE tgname = 'new_meme_insert' AND tgrelid = to_regclass('"kpoppop"."Meme"')
)`,
          },
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
