-- AlterTable: preserve existing runner profiles by backfilling submission time.
ALTER TABLE "runner_profiles"
ADD COLUMN "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "reviewed_at" TIMESTAMPTZ(3),
ADD COLUMN "reviewed_by_user_id" UUID,
ADD COLUMN "review_reason" VARCHAR(500);

ALTER TABLE "runner_profiles"
ADD CONSTRAINT "runner_profiles_review_reason_check"
CHECK ("review_reason" IS NULL OR length(btrim("review_reason")) BETWEEN 5 AND 500);

CREATE INDEX "runner_profiles_reviewed_by_user_id_idx"
ON "runner_profiles"("reviewed_by_user_id");

CREATE INDEX "runner_profiles_submitted_at_idx"
ON "runner_profiles"("submitted_at");

-- Reviewer deletion must not delete an application or its applicant.
ALTER TABLE "runner_profiles"
ADD CONSTRAINT "runner_profiles_reviewed_by_user_id_fkey"
FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
