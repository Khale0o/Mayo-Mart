-- AlterEnum
ALTER TYPE "order_status" ADD VALUE 'COMPLETED' AFTER 'IN_PROGRESS';

-- AlterTable
ALTER TABLE "orders"
ADD COLUMN "execution_started_at" TIMESTAMPTZ(3),
ADD COLUMN "completed_at" TIMESTAMPTZ(3),
ADD CONSTRAINT "orders_execution_timestamps_check"
CHECK (
  ("completed_at" IS NULL OR (
    "execution_started_at" IS NOT NULL
    AND "completed_at" >= "execution_started_at"
  ))
  AND (
    "status" <> 'COMPLETED'
    OR ("execution_started_at" IS NOT NULL AND "completed_at" IS NOT NULL)
  )
);

ALTER TABLE "order_stops"
ADD CONSTRAINT "order_stops_execution_timestamps_check"
CHECK (
  ("completed_at" IS NULL OR (
    "arrived_at" IS NOT NULL
    AND "completed_at" >= "arrived_at"
  ))
  AND ("status" <> 'ARRIVED' OR "arrived_at" IS NOT NULL)
  AND (
    "status" <> 'COMPLETED'
    OR ("arrived_at" IS NOT NULL AND "completed_at" IS NOT NULL)
  )
);

-- CreateTable
CREATE TABLE "stop_status_history" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "stop_id" UUID NOT NULL,
  "previous_status" "stop_status",
  "new_status" "stop_status" NOT NULL,
  "actor_user_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "stop_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stop_status_history_stop_created_idx"
ON "stop_status_history"("stop_id", "created_at");

CREATE INDEX "stop_status_history_actor_idx"
ON "stop_status_history"("actor_user_id");

-- AddForeignKey
ALTER TABLE "stop_status_history"
ADD CONSTRAINT "stop_status_history_stop_id_fkey"
FOREIGN KEY ("stop_id") REFERENCES "order_stops"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stop_status_history"
ADD CONSTRAINT "stop_status_history_actor_user_id_fkey"
FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve append-only execution history.
CREATE FUNCTION "prevent_stop_status_history_mutation"()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'stop_status_history is immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "stop_status_history_immutable_trigger"
BEFORE UPDATE OR DELETE ON "stop_status_history"
FOR EACH ROW EXECUTE FUNCTION "prevent_stop_status_history_mutation"();
