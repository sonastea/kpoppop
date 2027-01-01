-- These also have what decides if a post or comment shows, so that counting them only reads the index.
-- They take the place of the ones below, which stay until these are there.
CREATE INDEX "Meme_authorId_active_flagged_id_idx" ON "Meme"("authorId", "active", "flagged", "id");
CREATE INDEX "Comment_memeId_active_id_idx" ON "Comment"("memeId", "active", "id");

DROP INDEX IF EXISTS "Meme_authorId_idx";
DROP INDEX IF EXISTS "Comment_memeId_id_idx";

-- Deleting a comment looks for reports about it, twice
CREATE INDEX "ReportComment_commentId_idx" ON "ReportComment"("commentId");

-- For deleting the sessions that ended, without reading all of the others
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
