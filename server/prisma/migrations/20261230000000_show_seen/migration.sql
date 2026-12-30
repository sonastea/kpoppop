-- Whether others can see when this user has seen their messages, and the other way around.
ALTER TABLE "User" ADD COLUMN "showSeen" BOOLEAN NOT NULL DEFAULT true;
