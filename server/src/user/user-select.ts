import { Prisma } from '@prisma/client';

/** What everybody can see of a user. */
export const UserProfileData = {
  id: true,
  username: true,
  createdAt: true,
  displayname: true,
  role: true,
  banner: true,
  photo: true,
  status: true,
} satisfies Prisma.UserSelect;

export const SocialMediaLinkData = {
  uuid: true,
  title: true,
  url: true,
} satisfies Prisma.SocialMediaSelect;

/** What is needed to message someone. */
export const UserCardData = {
  id: true,
  username: true,
  displayname: true,
  photo: true,
  status: true,
} satisfies Prisma.UserSelect;
