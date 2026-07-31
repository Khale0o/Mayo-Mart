-- CreateEnum
CREATE TYPE "outbox_event_status" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "dispatch_run_status" AS ENUM ('PENDING', 'SEARCHING', 'ASSIGNED', 'MANUAL_REVIEW', 'CANCELLED');

-- CreateEnum
CREATE TYPE "dispatch_offer_status" AS ENUM ('OFFERED', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "dispatch_metric_source" AS ENUM ('DISPATCH_POSTGIS_ESTIMATE');

-- CreateEnum
CREATE TYPE "assignment_source" AS ENUM ('AUTOMATIC', 'MANUAL');

-- CreateEnum
CREATE TYPE "assignment_status" AS ENUM ('ACTIVE', 'RELEASED', 'CANCELLED');

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_type" VARCHAR(100) NOT NULL,
    "aggregate_type" VARCHAR(80) NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "deduplication_key" VARCHAR(200) NOT NULL,
    "payload" JSONB,
    "status" "outbox_event_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(3),
    "last_error_code" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispatch_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "status" "dispatch_run_status" NOT NULL DEFAULT 'PENDING',
    "current_round" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(3),
    "next_attempt_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "failure_code" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "dispatch_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispatch_offers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dispatch_run_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "runner_id" UUID NOT NULL,
    "round" INTEGER NOT NULL,
    "status" "dispatch_offer_status" NOT NULL DEFAULT 'OFFERED',
    "distance_estimate_meters" INTEGER NOT NULL,
    "metric_source" "dispatch_metric_source" NOT NULL DEFAULT 'DISPATCH_POSTGIS_ESTIMATE',
    "offered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "responded_at" TIMESTAMPTZ(3),
    "rejection_reason_code" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "dispatch_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "runner_id" UUID NOT NULL,
    "dispatch_run_id" UUID NOT NULL,
    "accepted_offer_id" UUID,
    "assignment_source" "assignment_source" NOT NULL,
    "assigned_by_user_id" UUID,
    "status" "assignment_status" NOT NULL DEFAULT 'ACTIVE',
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_at" TIMESTAMPTZ(3),
    "release_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "order_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "outbox_events_deduplication_key" ON "outbox_events"("deduplication_key");

-- CreateIndex
CREATE INDEX "outbox_events_publishable_idx" ON "outbox_events"("status", "available_at");

-- CreateIndex
CREATE INDEX "outbox_events_recovery_idx" ON "outbox_events"("status", "locked_at");

-- CreateIndex
CREATE INDEX "outbox_events_aggregate_idx" ON "outbox_events"("aggregate_type", "aggregate_id");

-- CreateIndex
CREATE INDEX "dispatch_runs_order_created_idx" ON "dispatch_runs"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "dispatch_runs_status_attempt_idx" ON "dispatch_runs"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "dispatch_offers_runner_active_idx" ON "dispatch_offers"("runner_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "dispatch_offers_round_status_idx" ON "dispatch_offers"("dispatch_run_id", "round", "status");

-- CreateIndex
CREATE INDEX "dispatch_offers_order_idx" ON "dispatch_offers"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "dispatch_offers_run_runner_round_key" ON "dispatch_offers"("dispatch_run_id", "runner_id", "round");

CREATE UNIQUE INDEX "dispatch_runs_one_active_per_order_key"
ON "dispatch_runs"("order_id")
WHERE "status" IN ('PENDING', 'SEARCHING', 'MANUAL_REVIEW');

CREATE UNIQUE INDEX "dispatch_offers_one_accepted_per_order_key"
ON "dispatch_offers"("order_id")
WHERE "status" = 'ACCEPTED';

-- CreateIndex
CREATE UNIQUE INDEX "order_assignments_accepted_offer_key" ON "order_assignments"("accepted_offer_id");

-- CreateIndex
CREATE INDEX "order_assignments_order_history_idx" ON "order_assignments"("order_id", "assigned_at");

-- CreateIndex
CREATE INDEX "order_assignments_runner_history_idx" ON "order_assignments"("runner_id", "assigned_at");

-- CreateIndex
CREATE INDEX "order_assignments_run_idx" ON "order_assignments"("dispatch_run_id");

-- CreateIndex
CREATE INDEX "order_assignments_actor_idx" ON "order_assignments"("assigned_by_user_id");

CREATE UNIQUE INDEX "order_assignments_one_active_order_key"
ON "order_assignments"("order_id")
WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "order_assignments_one_active_runner_key"
ON "order_assignments"("runner_id")
WHERE "status" = 'ACTIVE';

ALTER TABLE "outbox_events"
  ADD CONSTRAINT "outbox_events_attempts_check" CHECK ("attempts" >= 0);

ALTER TABLE "dispatch_runs"
  ADD CONSTRAINT "dispatch_runs_round_check" CHECK ("current_round" >= 0);

ALTER TABLE "dispatch_offers"
  ADD CONSTRAINT "dispatch_offers_round_check" CHECK ("round" > 0),
  ADD CONSTRAINT "dispatch_offers_distance_check" CHECK ("distance_estimate_meters" >= 0),
  ADD CONSTRAINT "dispatch_offers_expiry_check" CHECK ("expires_at" > "offered_at");

ALTER TABLE "order_assignments"
  ADD CONSTRAINT "order_assignments_source_actor_check" CHECK (
    ("assignment_source" = 'AUTOMATIC' AND "assigned_by_user_id" IS NULL)
    OR ("assignment_source" = 'MANUAL' AND "assigned_by_user_id" IS NOT NULL)
  );

-- AddForeignKey
ALTER TABLE "dispatch_runs" ADD CONSTRAINT "dispatch_runs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_offers" ADD CONSTRAINT "dispatch_offers_dispatch_run_id_fkey" FOREIGN KEY ("dispatch_run_id") REFERENCES "dispatch_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_offers" ADD CONSTRAINT "dispatch_offers_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_offers" ADD CONSTRAINT "dispatch_offers_runner_id_fkey" FOREIGN KEY ("runner_id") REFERENCES "runner_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_assignments" ADD CONSTRAINT "order_assignments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_assignments" ADD CONSTRAINT "order_assignments_runner_id_fkey" FOREIGN KEY ("runner_id") REFERENCES "runner_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_assignments" ADD CONSTRAINT "order_assignments_dispatch_run_id_fkey" FOREIGN KEY ("dispatch_run_id") REFERENCES "dispatch_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_assignments" ADD CONSTRAINT "order_assignments_accepted_offer_id_fkey" FOREIGN KEY ("accepted_offer_id") REFERENCES "dispatch_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_assignments" ADD CONSTRAINT "order_assignments_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
