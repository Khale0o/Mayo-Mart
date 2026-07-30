-- CreateEnum
CREATE TYPE "auth_provider" AS ENUM ('FIREBASE');

-- AlterTable
ALTER TABLE "users"
ADD COLUMN "auth_provider" "auth_provider",
ADD COLUMN "auth_subject" VARCHAR(128);

-- An external identity is either wholly absent or wholly present.
ALTER TABLE "users"
ADD CONSTRAINT "users_auth_identity_complete_check"
CHECK (
  ("auth_provider" IS NULL AND "auth_subject" IS NULL)
  OR
  (
    "auth_provider" IS NOT NULL
    AND "auth_subject" IS NOT NULL
    AND length(btrim("auth_subject")) > 0
  )
);

-- CreateIndex
CREATE UNIQUE INDEX "users_auth_provider_auth_subject_key"
ON "users"("auth_provider", "auth_subject");
