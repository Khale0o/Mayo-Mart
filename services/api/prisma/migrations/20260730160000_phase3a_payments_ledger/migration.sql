-- Phase 3A provider-neutral payments and double-entry ledger.
-- CreateEnum
CREATE TYPE "payment_intent_status" AS ENUM ('REQUIRES_PAYMENT_METHOD', 'REQUIRES_ACTION', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "payment_attempt_status" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'REQUIRES_ACTION', 'CANCELLED');

-- CreateEnum
CREATE TYPE "provider_event_processing_status" AS ENUM ('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "refund_status" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ledger_account_type" AS ENUM ('ASSET', 'LIABILITY');

-- CreateEnum
CREATE TYPE "ledger_normal_balance" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "ledger_account_status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ledger_posting_direction" AS ENUM ('DEBIT', 'CREDIT');

-- AlterTable
ALTER TABLE "order_quotes"
ADD COLUMN "amount_due" DECIMAL(12,2),
ADD COLUMN "estimated_purchase_reserve" DECIMAL(12,2),
ADD COLUMN "service_subtotal" DECIMAL(12,2);

-- Existing Phase 2 quote total represented service fees. Preserve that meaning explicitly.
UPDATE "order_quotes"
SET "service_subtotal" = "total",
    "estimated_purchase_reserve" = 0,
    "amount_due" = "total";
ALTER TABLE "order_quotes"
ALTER COLUMN "amount_due" SET NOT NULL,
ALTER COLUMN "estimated_purchase_reserve" SET NOT NULL,
ALTER COLUMN "service_subtotal" SET NOT NULL;
ALTER TABLE "order_quotes"
ADD CONSTRAINT "order_quotes_funding_values_check"
CHECK (
  "service_subtotal" >= 0
  AND "estimated_purchase_reserve" >= 0
  AND "amount_due" > 0
  AND "amount_due" = "service_subtotal" + "estimated_purchase_reserve"
);

-- CreateTable
CREATE TABLE "payment_intents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "customer_user_id" UUID NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "provider_intent_reference" VARCHAR(160),
    "idempotency_key" VARCHAR(160) NOT NULL,
    "request_fingerprint" VARCHAR(64) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "payment_intent_status" NOT NULL DEFAULT 'REQUIRES_PAYMENT_METHOD',
    "failure_code" VARCHAR(80),
    "safe_failure_message" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "confirmed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "payment_intents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_intent_id" UUID NOT NULL,
    "provider_attempt_reference" VARCHAR(160),
    "status" "payment_attempt_status" NOT NULL DEFAULT 'PENDING',
    "safe_error_code" VARCHAR(80),
    "safe_error_message" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_provider_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "provider" VARCHAR(40) NOT NULL,
    "provider_event_id" VARCHAR(160) NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "provider_payment_reference" VARCHAR(160),
    "payload" JSONB,
    "processing_status" "provider_event_processing_status" NOT NULL DEFAULT 'RECEIVED',
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "processing_error_code" VARCHAR(80),

    CONSTRAINT "payment_provider_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_intent_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "refund_status" NOT NULL DEFAULT 'PENDING',
    "provider_refund_reference" VARCHAR(160),
    "requested_by_user_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(80) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "account_type" "ledger_account_type" NOT NULL,
    "normal_balance" "ledger_normal_balance" NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "ledger_account_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_journals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_type" VARCHAR(100) NOT NULL,
    "source_type" VARCHAR(80) NOT NULL,
    "source_reference" VARCHAR(160) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "description" VARCHAR(300) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_journals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_postings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "journal_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "direction" "ledger_posting_direction" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_postings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_intents_order_created_idx" ON "payment_intents"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_intents_status_idx" ON "payment_intents"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_intents_customer_idempotency_key" ON "payment_intents"("customer_user_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payment_intents_provider_reference_key" ON "payment_intents"("provider", "provider_intent_reference");

CREATE UNIQUE INDEX "payment_intents_one_success_per_order_key"
ON "payment_intents"("order_id") WHERE "status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED');

CREATE UNIQUE INDEX "payment_intents_one_active_per_order_key"
ON "payment_intents"("order_id") WHERE "status" IN
('REQUIRES_PAYMENT_METHOD', 'REQUIRES_ACTION', 'PROCESSING', 'SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateIndex
CREATE INDEX "payment_attempts_intent_created_idx" ON "payment_attempts"("payment_intent_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_provider_reference_key" ON "payment_attempts"("payment_intent_id", "provider_attempt_reference");

-- CreateIndex
CREATE INDEX "payment_provider_events_processing_idx" ON "payment_provider_events"("processing_status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_provider_events_provider_event_key" ON "payment_provider_events"("provider", "provider_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_provider_reference_key" ON "refunds"("provider_refund_reference");

-- CreateIndex
CREATE INDEX "refunds_order_created_idx" ON "refunds"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "refunds_intent_status_idx" ON "refunds"("payment_intent_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_requester_idempotency_key" ON "refunds"("requested_by_user_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_code_currency_key" ON "ledger_accounts"("code", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_journals_source_key" ON "ledger_journals"("source_type", "source_reference");

-- CreateIndex
CREATE INDEX "ledger_postings_journal_idx" ON "ledger_postings"("journal_id");

-- CreateIndex
CREATE INDEX "ledger_postings_account_idx" ON "ledger_postings"("account_id");

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_customer_user_id_fkey" FOREIGN KEY ("customer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_payment_intent_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_intent_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_postings" ADD CONSTRAINT "ledger_postings_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "ledger_journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_postings" ADD CONSTRAINT "ledger_postings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Financial range and currency protections.
ALTER TABLE "payment_intents"
ADD CONSTRAINT "payment_intents_amount_currency_check"
CHECK ("amount" > 0 AND "currency" ~ '^[A-Z]{3}$');
ALTER TABLE "refunds"
ADD CONSTRAINT "refunds_amount_currency_check"
CHECK ("amount" > 0 AND "currency" ~ '^[A-Z]{3}$');
ALTER TABLE "ledger_accounts"
ADD CONSTRAINT "ledger_accounts_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "ledger_journals"
ADD CONSTRAINT "ledger_journals_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "ledger_postings"
ADD CONSTRAINT "ledger_postings_amount_check" CHECK ("amount" > 0);

-- Captured financial identity becomes immutable after success.
CREATE FUNCTION "protect_succeeded_payment_intent"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')
     AND (
       NEW."order_id" <> OLD."order_id"
       OR NEW."customer_user_id" <> OLD."customer_user_id"
       OR NEW."provider" <> OLD."provider"
       OR NEW."provider_intent_reference" IS DISTINCT FROM OLD."provider_intent_reference"
       OR NEW."currency" <> OLD."currency"
       OR NEW."amount" <> OLD."amount"
     ) THEN
    RAISE EXCEPTION 'succeeded payment financial identity is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "payment_intents_succeeded_identity_trigger"
BEFORE UPDATE ON "payment_intents"
FOR EACH ROW EXECUTE FUNCTION "protect_succeeded_payment_intent"();

CREATE FUNCTION "protect_succeeded_refund"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'SUCCEEDED'
     AND (
       NEW."payment_intent_id" <> OLD."payment_intent_id"
       OR NEW."order_id" <> OLD."order_id"
       OR NEW."amount" <> OLD."amount"
       OR NEW."currency" <> OLD."currency"
       OR NEW."provider_refund_reference" IS DISTINCT FROM OLD."provider_refund_reference"
     ) THEN
    RAISE EXCEPTION 'succeeded refund financial identity is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "refunds_succeeded_identity_trigger"
BEFORE UPDATE ON "refunds"
FOR EACH ROW EXECUTE FUNCTION "protect_succeeded_refund"();

-- Ledger journals and postings are append-only.
CREATE FUNCTION "prevent_ledger_mutation"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger records are immutable';
END;
$$;
CREATE TRIGGER "ledger_journals_immutable_trigger"
BEFORE UPDATE OR DELETE ON "ledger_journals"
FOR EACH ROW EXECUTE FUNCTION "prevent_ledger_mutation"();
CREATE TRIGGER "ledger_postings_immutable_trigger"
BEFORE UPDATE OR DELETE ON "ledger_postings"
FOR EACH ROW EXECUTE FUNCTION "prevent_ledger_mutation"();

-- At commit each journal must have matching currency and exactly balanced debits/credits.
CREATE FUNCTION "enforce_balanced_ledger_journal"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_journal UUID := COALESCE(NEW."journal_id", OLD."journal_id");
  debit_total NUMERIC(18,2);
  credit_total NUMERIC(18,2);
  posting_count INTEGER;
  currency_mismatch INTEGER;
BEGIN
  SELECT
    COALESCE(SUM(CASE WHEN p."direction" = 'DEBIT' THEN p."amount" ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN p."direction" = 'CREDIT' THEN p."amount" ELSE 0 END), 0),
    COUNT(*),
    COUNT(*) FILTER (WHERE a."currency" <> j."currency")
  INTO debit_total, credit_total, posting_count, currency_mismatch
  FROM "ledger_journals" j
  LEFT JOIN "ledger_postings" p ON p."journal_id" = j."id"
  LEFT JOIN "ledger_accounts" a ON a."id" = p."account_id"
  WHERE j."id" = target_journal
  GROUP BY j."id";
  IF posting_count < 2 OR debit_total <> credit_total OR currency_mismatch <> 0 THEN
    RAISE EXCEPTION 'ledger journal must be balanced and currency-consistent';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER "ledger_postings_balance_trigger"
AFTER INSERT ON "ledger_postings"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "enforce_balanced_ledger_journal"();
