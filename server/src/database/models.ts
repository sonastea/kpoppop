import type { Scalars } from '@prisma/orm-postgres/components/runtime';
import type {
  Condition,
  CreateInput,
  ModelAccessor,
  ScalarUpdateInput,
} from '@prisma/orm-postgres/orm-client';
import type { Contract, Models } from '../prisma/contract.d.js';

export type User = Scalars<Models.kpoppop_User>;
export type Meme = Scalars<Models.kpoppop_Meme>;
export type DiscordUser = Scalars<Models.kpoppop_DiscordUser>;

export type CreateUser = CreateInput<Contract, 'User'>;
export type UpdateUser = ScalarUpdateInput<Contract, 'User'>;
export type CreateDiscordUser = CreateInput<Contract, 'DiscordUser'>;
export type CreateMeme = CreateInput<Contract, 'Meme'>;
export type UpdateMeme = ScalarUpdateInput<Contract, 'Meme'>;
export type CreateComment = CreateInput<Contract, 'Comment'>;
export type CreateReportMeme = CreateInput<Contract, 'ReportMeme'>;
export type CreateReportComment = CreateInput<Contract, 'ReportComment'>;
export type CreateReportUser = CreateInput<Contract, 'ReportUser'>;
export type CreateSocialMedia = CreateInput<Contract, 'SocialMedia'>;
export type UserFilter = (user: ModelAccessor<Contract, 'User', 'kpoppop'>) => Condition<Contract>;

/** Updating or deleting returns null when there is no such row. */
export const orThrow = <Row>(row: Row | null): Row => {
  if (row === null) throw new Error('There is no such row.');
  return row;
};

const UNIQUE_VIOLATION = '23505';

export const isUniqueViolation = (error: unknown) =>
  error instanceof Error && 'sqlState' in error && error.sqlState === UNIQUE_VIOLATION;
