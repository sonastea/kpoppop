-- When its author removed it, which moderators can't undo.
ALTER TABLE "Meme" ADD COLUMN "removedAt" TIMESTAMPTZ;

-- Moderators hide with both, so these were removed by their author.
UPDATE "Meme" SET "removedAt" = COALESCE("updatedAt", now()) WHERE NOT "active" AND NOT "flagged";
