/** What everybody can see of a user. */
export const UserProfileData = [
  'id',
  'username',
  'createdAt',
  'displayname',
  'role',
  'banner',
  'photo',
  'status',
] as const;

export const SocialMediaLinkData = ['uuid', 'title', 'url'] as const;

/** What is needed to message someone. */
export const UserCardData = ['id', 'username', 'displayname', 'photo', 'status'] as const;

/** What a moderator gets back after changing a user. */
export const ModeratedUserData = ['id', 'username', 'status'] as const;
