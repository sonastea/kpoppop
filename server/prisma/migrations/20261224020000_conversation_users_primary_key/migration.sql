-- Prisma 6 and later expect a primary key here instead of a unique index.
-- Some databases already have it.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = '"_ConversationToUser"'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE "_ConversationToUser"
      ADD CONSTRAINT "_ConversationToUser_AB_pkey" PRIMARY KEY ("A", "B");
  END IF;
END $$;

DROP INDEX IF EXISTS "_ConversationToUser_AB_unique";
