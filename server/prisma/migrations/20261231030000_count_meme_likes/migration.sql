-- Keeps "MemeLikeTotal" up to date, in the same transaction as the like. Prisma doesn't know about
-- triggers, so the tests run this file as well.

-- Prisma doesn't do this, and somebody could like a post halfway
BEGIN;

CREATE FUNCTION count_meme_like() RETURNS trigger
LANGUAGE plpgsql
-- Finds the table whatever the schema is, also for somebody who connects with another one
SET search_path FROM CURRENT
AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    UPDATE "MemeLikeTotal" SET "likes" = "likes" - 1 WHERE "memeId" = OLD."memeId";
  END IF;
  IF TG_OP <> 'DELETE' THEN
    INSERT INTO "MemeLikeTotal" AS total ("memeId", "likes") VALUES (NEW."memeId", 1)
    ON CONFLICT ("memeId") DO UPDATE SET "likes" = total."likes" + 1;
  END IF;
  RETURN NULL;
END;
$$;

-- This also locks the table, so nobody can like anything until the end. Without that, likes would be
-- missed or counted twice below.
CREATE TRIGGER count_meme_like AFTER INSERT OR DELETE OR UPDATE OF "memeId" ON "UserMemeLike"
  FOR EACH ROW EXECUTE FUNCTION count_meme_like();

INSERT INTO "MemeLikeTotal" ("memeId", "likes")
SELECT "memeId", count(*) FROM "UserMemeLike" GROUP BY "memeId";

COMMIT;
