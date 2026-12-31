-- Also finds the comments of a post in order. It takes the place of the index on only `memeId`, which
-- stays until this one is there.
CREATE INDEX "Comment_memeId_id_idx" ON "Comment"("memeId", "id");

DROP INDEX IF EXISTS "Comment_memeId_idx";
