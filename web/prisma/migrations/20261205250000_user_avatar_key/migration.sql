-- User preset avatar selection (funny_avatars 01–28)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatarKey" TEXT;
