-- CreateTable
CREATE TABLE "MemeLikeTotal" (
    "memeId" INTEGER NOT NULL,
    "likes" INTEGER NOT NULL,

    CONSTRAINT "MemeLikeTotal_pkey" PRIMARY KEY ("memeId")
);

-- CreateIndex
CREATE INDEX "MemeLikeTotal_likes_memeId_idx" ON "MemeLikeTotal"("likes", "memeId");

-- AddForeignKey
ALTER TABLE "MemeLikeTotal" ADD CONSTRAINT "MemeLikeTotal_memeId_fkey" FOREIGN KEY ("memeId") REFERENCES "Meme"("id") ON DELETE CASCADE ON UPDATE CASCADE;
