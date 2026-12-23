-- CreateIndex
CREATE INDEX "Meme_authorId_idx" ON "Meme"("authorId");

-- CreateIndex
CREATE INDEX "Comment_memeId_idx" ON "Comment"("memeId");

-- CreateIndex
CREATE INDEX "SocialMedia_userId_idx" ON "SocialMedia"("userId");

-- CreateIndex
CREATE INDEX "UserMemeLike_memeId_idx" ON "UserMemeLike"("memeId");
