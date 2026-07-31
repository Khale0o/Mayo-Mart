-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('DRAFT', 'QUOTED', 'AWAITING_PAYMENT', 'PAYMENT_CONFIRMED', 'SEARCHING_FOR_RUNNER', 'ASSIGNED', 'IN_PROGRESS', 'OUT_FOR_DELIVERY', 'DELIVERED', 'SETTLED', 'EXPIRED', 'CANCELLED', 'FAILED', 'DISPUTED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('NOT_REQUIRED', 'PENDING', 'AUTHORIZED', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "stop_task_type" AS ENUM ('PURCHASE', 'PICKUP', 'DOCUMENT', 'PERSON_TO_PERSON');

-- CreateEnum
CREATE TYPE "stop_status" AS ENUM ('PENDING', 'RUNNER_HEADING_TO_STOP', 'ARRIVED', 'WAITING', 'PURCHASING', 'READY_FOR_PICKUP', 'PICKED_UP', 'COMPLETED', 'SKIPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "substitution_policy" AS ENUM ('CONTACT_CUSTOMER', 'BEST_MATCH', 'NO_SUBSTITUTION');

-- CreateEnum
CREATE TYPE "stop_item_status" AS ENUM ('REQUESTED', 'FOUND', 'SUBSTITUTED', 'UNAVAILABLE', 'PURCHASED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "pricing_rule_status" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "route_metric_source" AS ENUM ('POSTGIS_ESTIMATE');

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_user_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "runner_id" UUID,
    "saved_delivery_address_id" UUID,
    "delivery_formatted_address" VARCHAR(500) NOT NULL,
    "delivery_latitude" DECIMAL(9,6) NOT NULL,
    "delivery_longitude" DECIMAL(9,6) NOT NULL,
    "delivery_location" geometry(Point,4326) GENERATED ALWAYS AS (
        ST_SetSRID(ST_MakePoint(("delivery_longitude")::double precision, ("delivery_latitude")::double precision), 4326)
    ) STORED,
    "status" "order_status" NOT NULL DEFAULT 'DRAFT',
    "payment_status" "payment_status" NOT NULL DEFAULT 'NOT_REQUIRED',
    "currency" CHAR(3) NOT NULL,
    "quoted_total" DECIMAL(12,2),
    "final_total" DECIMAL(12,2),
    "cancellation_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "confirmed_at" TIMESTAMPTZ(3),
    "delivered_at" TIMESTAMPTZ(3),

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "orders_delivery_latitude_check" CHECK ("delivery_latitude" BETWEEN -90 AND 90),
    CONSTRAINT "orders_delivery_longitude_check" CHECK ("delivery_longitude" BETWEEN -180 AND 180),
    CONSTRAINT "orders_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
    CONSTRAINT "orders_totals_check" CHECK (("quoted_total" IS NULL OR "quoted_total" >= 0) AND ("final_total" IS NULL OR "final_total" >= 0))
);

-- CreateTable
CREATE TABLE "order_stops" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "task_type" "stop_task_type" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "formatted_address" VARCHAR(500) NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "location" geometry(Point,4326) GENERATED ALWAYS AS (
        ST_SetSRID(ST_MakePoint(("longitude")::double precision, ("latitude")::double precision), 4326)
    ) STORED,
    "customer_instructions" VARCHAR(1000),
    "estimated_purchase_amount" DECIMAL(12,2),
    "actual_purchase_amount" DECIMAL(12,2),
    "status" "stop_status" NOT NULL DEFAULT 'PENDING',
    "arrived_at" TIMESTAMPTZ(3),
    "waiting_started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "order_stops_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_stops_sequence_check" CHECK ("sequence" BETWEEN 1 AND 3),
    CONSTRAINT "order_stops_coordinates_check" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180),
    CONSTRAINT "order_stops_amounts_check" CHECK (("estimated_purchase_amount" IS NULL OR "estimated_purchase_amount" >= 0) AND ("actual_purchase_amount" IS NULL OR "actual_purchase_amount" >= 0))
);

-- CreateTable
CREATE TABLE "stop_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "stop_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "quantity" DECIMAL(10,3) NOT NULL,
    "notes" VARCHAR(500),
    "substitution_policy" "substitution_policy" NOT NULL DEFAULT 'CONTACT_CUSTOMER',
    "estimated_amount" DECIMAL(12,2),
    "actual_amount" DECIMAL(12,2),
    "status" "stop_item_status" NOT NULL DEFAULT 'REQUESTED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "stop_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "stop_items_quantity_check" CHECK ("quantity" > 0),
    CONSTRAINT "stop_items_amounts_check" CHECK (("estimated_amount" IS NULL OR "estimated_amount" >= 0) AND ("actual_amount" IS NULL OR "actual_amount" >= 0))
);

-- CreateTable
CREATE TABLE "pricing_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(160) NOT NULL,
    "version" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "pricing_rule_status" NOT NULL DEFAULT 'DRAFT',
    "base_fee" DECIMAL(12,2) NOT NULL,
    "included_distance_meters" INTEGER NOT NULL,
    "per_kilometer_fee" DECIMAL(12,4) NOT NULL,
    "additional_stop_fee" DECIMAL(12,2) NOT NULL,
    "shopping_service_fee" DECIMAL(12,2) NOT NULL,
    "free_waiting_minutes" INTEGER NOT NULL,
    "per_waiting_minute_fee" DECIMAL(12,2) NOT NULL,
    "route_distance_multiplier" DECIMAL(6,3) NOT NULL,
    "minimum_customer_total" DECIMAL(12,2) NOT NULL,
    "effective_from" TIMESTAMPTZ(3) NOT NULL,
    "effective_to" TIMESTAMPTZ(3),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pricing_rules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pricing_rules_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
    CONSTRAINT "pricing_rules_version_check" CHECK ("version" > 0),
    CONSTRAINT "pricing_rules_values_check" CHECK (
      "base_fee" >= 0 AND "included_distance_meters" >= 0 AND "per_kilometer_fee" >= 0
      AND "additional_stop_fee" >= 0 AND "shopping_service_fee" >= 0
      AND "free_waiting_minutes" >= 0 AND "per_waiting_minute_fee" >= 0
      AND "route_distance_multiplier" >= 1 AND "minimum_customer_total" >= 0
    ),
    CONSTRAINT "pricing_rules_effective_range_check" CHECK ("effective_to" IS NULL OR "effective_to" > "effective_from")
);

-- CreateTable
CREATE TABLE "order_quotes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "pricing_rule_id" UUID NOT NULL,
    "pricing_version" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "metric_source" "route_metric_source" NOT NULL,
    "distance_meters" INTEGER NOT NULL,
    "base_fee" DECIMAL(12,2) NOT NULL,
    "distance_fee" DECIMAL(12,2) NOT NULL,
    "stops_fee" DECIMAL(12,2) NOT NULL,
    "shopping_fee" DECIMAL(12,2) NOT NULL,
    "waiting_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "minimum_adjustment" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_quotes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_quotes_values_check" CHECK (
      "distance_meters" >= 0 AND "base_fee" >= 0 AND "distance_fee" >= 0
      AND "stops_fee" >= 0 AND "shopping_fee" >= 0 AND "waiting_fee" >= 0
      AND "minimum_adjustment" >= 0 AND "total" >= 0
    )
);

-- CreateTable
CREATE TABLE "order_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "previous_status" "order_status",
    "new_status" "order_status" NOT NULL,
    "actor_user_id" UUID,
    "reason" VARCHAR(500),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "orders_customer_created_idx" ON "orders"("customer_user_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

-- CreateIndex
CREATE INDEX "orders_runner_id_idx" ON "orders"("runner_id");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

CREATE INDEX "orders_delivery_location_gist_idx" ON "orders" USING GIST ("delivery_location");

-- CreateIndex
CREATE INDEX "order_stops_order_id_idx" ON "order_stops"("order_id");

-- CreateIndex
CREATE INDEX "order_stops_status_idx" ON "order_stops"("status");

CREATE INDEX "order_stops_location_gist_idx" ON "order_stops" USING GIST ("location");

-- CreateIndex
CREATE UNIQUE INDEX "order_stops_order_sequence_key" ON "order_stops"("order_id", "sequence");

-- CreateIndex
CREATE INDEX "stop_items_stop_id_idx" ON "stop_items"("stop_id");

-- CreateIndex
CREATE INDEX "pricing_rules_applicable_idx" ON "pricing_rules"("currency", "status", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_rules_name_version_key" ON "pricing_rules"("name", "version");

-- CreateIndex
CREATE INDEX "order_quotes_order_created_idx" ON "order_quotes"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "order_status_history_order_created_idx" ON "order_status_history"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "order_status_history_actor_idx" ON "order_status_history"("actor_user_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_user_id_fkey" FOREIGN KEY ("customer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_runner_id_fkey" FOREIGN KEY ("runner_id") REFERENCES "runner_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_saved_delivery_address_id_fkey" FOREIGN KEY ("saved_delivery_address_id") REFERENCES "addresses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_stops" ADD CONSTRAINT "order_stops_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stop_items" ADD CONSTRAINT "stop_items_stop_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "order_stops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_quotes" ADD CONSTRAINT "order_quotes_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_quotes" ADD CONSTRAINT "order_quotes_pricing_rule_id_fkey" FOREIGN KEY ("pricing_rule_id") REFERENCES "pricing_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prevent overlapping active pricing periods for the same currency.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "pricing_rules"
ADD CONSTRAINT "pricing_rules_active_period_exclusion"
EXCLUDE USING GIST (
  "currency" WITH =,
  tstzrange("effective_from", COALESCE("effective_to", 'infinity'::timestamptz), '[)') WITH &&
)
WHERE ("status" = 'ACTIVE');

-- Quotes and status history are historical records and must never be mutated.
CREATE FUNCTION "prevent_order_quote_mutation"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'order_quotes are immutable';
END;
$$;
CREATE TRIGGER "order_quotes_immutable_trigger"
BEFORE UPDATE OR DELETE ON "order_quotes"
FOR EACH ROW EXECUTE FUNCTION "prevent_order_quote_mutation"();

CREATE FUNCTION "prevent_order_status_history_mutation"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'order_status_history is immutable';
END;
$$;
CREATE TRIGGER "order_status_history_immutable_trigger"
BEFORE UPDATE OR DELETE ON "order_status_history"
FOR EACH ROW EXECUTE FUNCTION "prevent_order_status_history_mutation"();
